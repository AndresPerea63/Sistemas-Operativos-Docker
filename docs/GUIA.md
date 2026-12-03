# Guía técnica: entorno de contenedores con Docker sobre WSL2

**Universidad del Valle, sede Tuluá · Ingeniería de Sistemas · Sistemas Operativos**

Esta guía explica, paso a paso, cómo construir un entorno controlado con Docker Compose desde Windows usando WSL2 con Ubuntu. Está escrita sobre el proyecto real de este repositorio, así que los nombres de servicios, puertos y archivos coinciden con lo que encontrarás en las carpetas.

> **Sobre las salidas de ejemplo.** Los bloques de "Salida esperada" son ejemplos típicos. Los números de versión, los identificadores y las fechas cambiarán en tu máquina. Lo importante es que la **forma** de la salida sea parecida.
>
> **Pruebas reales.** Las secciones de la API, pgAdmin, Jupyter Lab y la administración del entorno (6.3, 6.4, 6.5, 5.1 y 7) incorporan las pruebas hechas en un entorno real por la Persona 2 (Santiago Romero Restrepo) el 2 de diciembre de 2026. Los errores marcados como *"ocurrió durante la construcción"* son errores que realmente aparecieron y se resolvieron.

**Cómo está organizada cada sección:** primero *qué* se hace, luego *por qué*, después el *resultado esperado* y por último *cómo verificarlo*.

## Índice

1. [Conceptos previos](#1-conceptos-previos)
2. [Arquitectura del entorno](#2-arquitectura-del-entorno)
3. [Requisitos previos: WSL2, Docker, Compose y Git](#3-requisitos-previos-wsl2-docker-compose-y-git)
4. [Configuración inicial](#4-configuración-inicial)
5. [Desarrollo del entorno Docker](#5-desarrollo-del-entorno-docker)
6. [Configuración de cada servicio](#6-configuración-de-cada-servicio)
7. [Administración del entorno](#7-administración-del-entorno)
8. [Publicación en GitHub](#8-publicación-en-github)
9. [Errores comunes y soluciones](#9-errores-comunes-y-soluciones)
10. [Buenas prácticas](#10-buenas-prácticas)
11. [Lista de verificación de entrega](#11-lista-de-verificación-de-entrega)

---

## 1. Conceptos previos

| Concepto | Qué es | Analogía |
|---|---|---|
| **Imagen** | Plantilla de solo lectura con el sistema de archivos y la aplicación ya preparados. | La receta y los ingredientes empacados. |
| **Contenedor** | Una imagen en ejecución: un proceso aislado con su propio sistema de archivos, red y procesos. | El plato ya cocinado. |
| **Dockerfile** | Archivo de texto con las instrucciones para construir una imagen propia. | La receta escrita. |
| **Volumen** | Almacenamiento que vive fuera del contenedor y sobrevive a su eliminación. | El refrigerador donde guardas sobras. |
| **Red de Docker** | Red virtual que conecta contenedores y les da DNS interno por nombre. | Una oficina con intercomunicador. |
| **Docker Compose** | Herramienta que describe varios contenedores en un solo archivo (`docker-compose.yml`) y los levanta juntos. | El menú completo en vez de pedir plato por plato. |

**Contenedor frente a máquina virtual.** Una máquina virtual incluye un sistema operativo completo. Un contenedor comparte el kernel del anfitrión y solo empaca la aplicación con sus dependencias. Por eso arranca en segundos y consume menos recursos.

**Docker no es el contenedor.** Es la plataforma que permite construir imágenes, ejecutarlas como contenedores y compartirlas en registros como Docker Hub.

---

## 2. Arquitectura del entorno

Seis servicios, todos conectados por una misma red virtual llamada `red_entorno`:

```mermaid
flowchart LR
    U["Navegador en Windows"] -->|":80"| N["nginx"]
    U -->|":5050"| P["pgAdmin 4"]
    U -->|":8888"| J["Jupyter Lab"]
    N -->|"/api/ → :3000"| A["api (Node.js + Express)"]
    N -->|"/monitor/ → :8000"| M["monitor (Flask + psutil)"]
    A --> DB[("postgres :5432")]
    P --> DB
    J --> DB
    DB --- V[("volumen pgdata")]
```

| Servicio | Contenedor | Imagen | Puerto host → contenedor | Acceso |
|---|---|---|---|---|
| Servidor web | `nginx` | `nginx:alpine` | 80 → 80 | http://localhost |
| API | `api` | construida desde `./api` (`node:20-alpine`) | *no se publica* | http://localhost/api/ (a través de nginx) |
| Base de datos | `postgres` | `postgres:16` | 5432 → 5432 | `localhost:5432` o `postgres:5432` desde otros contenedores |
| pgAdmin | `pgadmin` | `dpage/pgadmin4` | 5050 → 80 | http://localhost:5050 |
| Jupyter Lab | `jupyter` | construida desde `./jupyter` | 8888 → 8888 | http://localhost:8888 |
| App de monitoreo | `monitor` | construida desde `./monitor` (`python:3.12-slim`) | *no se publica* | http://localhost/monitor/ (a través de nginx) |

Observa que **la API y la app de monitoreo no publican ningún puerto**: solo se llega a ellas a través de nginx, que actúa como *proxy inverso*. Es un patrón común en producción, porque deja una sola puerta de entrada.

---

## 3. Requisitos previos: WSL2, Docker, Compose y Git

### 3.1 Instalar WSL2 con Ubuntu

**Qué se hace.** Se instala el subsistema de Windows para Linux (versión 2) con la distribución Ubuntu.

**Por qué.** Docker Engine es una tecnología de Linux. WSL2 ejecuta un kernel Linux real dentro de Windows, así que los comandos y el comportamiento son los mismos que tendrías en un servidor.

Abre **PowerShell como administrador** y ejecuta:

```powershell
# Instala WSL2 y la distribución Ubuntu
wsl --install -d Ubuntu
```

Reinicia el equipo si Windows lo pide. Al abrir Ubuntu por primera vez te pedirá un **nombre de usuario** y una **contraseña** de Linux. Esa contraseña es la que usarás con `sudo`.

**Resultado esperado.** Ubuntu instalado y funcionando en WSL versión 2.

**Verificación**, de nuevo en PowerShell:

```powershell
wsl -l -v
```

```text
  NAME      STATE           VERSION
* Ubuntu    Running         2
```

La columna `VERSION` debe decir `2`. Si dice `1`, conviértela con `wsl --set-version Ubuntu 2`.

### 3.2 Activar systemd en Ubuntu

**Qué se hace.** Se habilita `systemd`, el gestor de servicios de Linux.

**Por qué.** El laboratorio usa `sudo systemctl start docker` para levantar el servicio. Sin `systemd`, ese comando falla en WSL.

Dentro de Ubuntu:

```bash
# Crea (o sobrescribe) la configuración de WSL para arrancar con systemd
sudo tee /etc/wsl.conf > /dev/null <<'EOF'
[boot]
systemd=true
EOF
```

Luego, en **PowerShell**, reinicia la distribución:

```powershell
wsl --shutdown
```

Vuelve a abrir Ubuntu y comprueba:

```bash
systemctl is-system-running
```

```text
running
```

También es válido `degraded`; lo importante es que no diga `offline`.

### 3.3 Instalar Docker Engine

**Qué se hace.** Se instala Docker Engine desde el repositorio oficial de Docker, no desde los paquetes antiguos de Ubuntu.

**Por qué.** Es la forma recomendada por Docker y garantiza versiones recientes. Además trae Compose como plugin (`docker compose`, sin guion).

Primero se prepara el repositorio oficial:

```bash
# Actualiza el índice de paquetes e instala utilidades para descargar por HTTPS
sudo apt-get update
sudo apt-get install -y ca-certificates curl

# Crea la carpeta donde se guardan las llaves de repositorios
sudo install -m 0755 -d /etc/apt/keyrings

# Descarga la llave GPG con la que Docker firma sus paquetes
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# Registra el repositorio de Docker para tu versión de Ubuntu
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
```

Después se instalan Docker Engine, el cliente, `containerd`, Buildx y el plugin de Compose:

```bash
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Y se arranca el servicio. Este es el comando que pide el enunciado del laboratorio:

```bash
sudo systemctl start docker
# Opcional: que Docker arranque solo cada vez que inicies Ubuntu
sudo systemctl enable docker
```

**Verificación:**

```bash
sudo docker run --rm hello-world
```

```text
Hello from Docker!
This message shows that your installation appears to be working correctly.
```

> **Alternativa:** Docker Desktop para Windows con integración WSL2. Para este laboratorio usamos Docker Engine dentro de Ubuntu, que es lo que pide el enunciado ("sobre Linux").

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| `System has not been booted with systemd` | `systemd` no está activo en WSL. | Repite el paso 3.2 y ejecuta `wsl --shutdown`. |
| `Cannot connect to the Docker daemon at unix:///var/run/docker.sock` | El servicio no está corriendo. | `sudo systemctl start docker`. |
| `E: Unable to locate package docker-ce` | El repositorio no quedó registrado. | Revisa el archivo `/etc/apt/sources.list.d/docker.list` y repite `sudo apt-get update`. |

### 3.4 Permitir usar Docker sin `sudo`

**Qué se hace.** Se agrega tu usuario al grupo `docker`.

**Por qué.** El socket de Docker pertenece al grupo `docker`. Si no estás en él, tendrías que anteponer `sudo` a todo comando.

```bash
# Agrega tu usuario actual al grupo docker
sudo usermod -aG docker $USER

# Aplica el cambio de grupo en esta terminal (o cierra y vuelve a abrir Ubuntu)
newgrp docker
```

**Verificación:**

```bash
docker ps
```

```text
CONTAINER ID   IMAGE   COMMAND   CREATED   STATUS   PORTS   NAMES
```

La tabla vacía es correcta: significa que Docker responde y que aún no hay contenedores corriendo.

> **Nota de seguridad.** Pertenecer al grupo `docker` equivale a tener privilegios de administrador en esa máquina. En tu equipo personal es aceptable; en un servidor compartido se hace con más cuidado.

### 3.5 Instalar y configurar Git

**Qué se hace.** Se instala Git y se le indica quién eres.

**Por qué.** Cada *commit* queda firmado con tu nombre y correo. Así se sabe quién hizo cada cambio en el trabajo en equipo.

```bash
sudo apt-get install -y git

git config --global user.name  "Tu Nombre Completo"
git config --global user.email "tu_correo@ejemplo.com"
git config --global init.defaultBranch main
```

**Verificación:**

```bash
git --version
git config --global --list
```

```text
git version 2.43.0
user.name=Tu Nombre Completo
user.email=tu_correo@ejemplo.com
init.defaultBranch=main
```

---

## 4. Configuración inicial

### 4.1 Verificar versiones instaladas

**Qué se hace.** Se ejecutan los comandos de versión de cada herramienta.

**Por qué.** Si algo falla después, lo primero que se pregunta es qué versiones tienes. Es el primer paso de cualquier diagnóstico.

El repositorio incluye un script que verifica todo de una vez. Antes de usarlo, ten en cuenta que este script también consulta nginx y PostgreSQL, así que esas partes solo funcionarán cuando el entorno esté levantado (sección 6).

```bash
bash scripts/verificar.sh
```

Para verificar solo las herramientas:

```bash
docker --version
docker compose version
git --version
```

```text
Docker version 27.x.x, build xxxxxxx
Docker Compose version v2.x.x
git version 2.x.x
```

### 4.2 Permisos y usuarios en Ubuntu

**Qué se hace.** Se trabaja con un usuario normal, no con `root`, y se protegen los archivos con secretos.

**Por qué.** Es el principio de mínimo privilegio. Un error con `root` puede dañar todo el sistema. Además, el archivo `.env` contiene contraseñas y no debe poder leerlo cualquier usuario del equipo.

```bash
# Muestra con qué usuario estás trabajando y a qué grupos perteneces
whoami
id

# Cuando exista el archivo .env, restringe su lectura solo a tu usuario
chmod 600 .env
ls -l .env
```

```text
-rw------- 1 usuario usuario 276 Dec  2 21:24 .env
```

Los permisos `-rw-------` significan que solo el propietario puede leer y escribir.

> **Recomendación importante.** Guarda el proyecto dentro del sistema de archivos de Linux (por ejemplo `~/proyectos/`) y **no** en `/mnt/c/...`. En WSL2, acceder a archivos de Windows es mucho más lento y puede causar problemas de permisos y de saltos de línea.

### 4.3 Estructura de carpetas

**Qué se hace.** Se crea una carpeta por servicio.

**Por qué.** Cada servicio tiene sus propios archivos de configuración. Separarlos hace el proyecto más fácil de entender y de mantener.

```bash
mkdir -p ~/proyectos && cd ~/proyectos
git clone https://github.com/AndresPerea63/Sistemas-Operativos-Docker.git
cd Sistemas-Operativos-Docker
```

La estructura resultante:

```text
Sistemas-Operativos-Docker/
├── docker-compose.yml        # Orquesta todos los servicios
├── .env.example              # Plantilla de variables de entorno (sí se sube a Git)
├── .env                      # Valores reales (NO se sube a Git)
├── .gitignore                # Archivos que Git debe ignorar
├── README.md                 # Documentación principal del proyecto
├── api/                      # API Node.js + Express
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── index.js
│   └── package.json
├── jupyter/                  # Jupyter Lab
│   ├── Dockerfile
│   └── notebooks/            # Notebooks que persisten en tu equipo
├── monitor/                  # App de monitoreo (Flask + psutil)
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── requirements.txt
│   ├── app.py
│   └── static/index.html
├── nginx/                    # Servidor web
│   ├── nginx.conf
│   └── html/index.html       # Página con los integrantes
├── postgres/
│   └── init.sql              # Tablas y usuarios iniciales
├── scripts/
│   └── verificar.sh          # Verificación rápida del entorno
└── docs/
    ├── GUIA.md               # Este documento
    └── capturas/             # Evidencias (imágenes)
```

**Verificación:** `ls -a` debe mostrar estas carpetas y archivos.

---

## 5. Desarrollo del entorno Docker

### 5.1 Variables de entorno con `.env`

**Qué se hace.** Se copia la plantilla `.env.example` a `.env`.

**Por qué.** Las contraseñas no se escriben dentro del `docker-compose.yml` ni del código. Así se pueden cambiar sin tocar el código y no se publican en GitHub por accidente.

```bash
cp .env.example .env
```

Contenido de la plantilla:

```dotenv
# PostgreSQL
POSTGRES_USER=admin
POSTGRES_PASSWORD=sistemas_operativos1
POSTGRES_DB=entorno_db


PGADMIN_EMAIL=admin@entorno.com
PGADMIN_PASSWORD=sistemas_operativos2
JUPYTER_TOKEN=sistemas_operativos3
```

> Los valores de ejemplo no llevan la letra «ñ» ni otros caracteres fuera del ASCII, porque pueden causar problemas de compatibilidad. Conviene hacer lo mismo con las contraseñas propias.
>
> Estos valores son solo de ejemplo para el laboratorio. **Cambia todas las contraseñas** en tu `.env` si el entorno va a ser accesible desde otra máquina.

Qué variable usa cada servicio:

| Variable | La usa | Para qué sirve |
|---|---|---|
| `POSTGRES_USER` | postgres, api, jupyter | Usuario principal de la base de datos. |
| `POSTGRES_PASSWORD` | postgres, api, jupyter | Contraseña de ese usuario. |
| `POSTGRES_DB` | postgres, api, jupyter | Nombre de la base de datos. |
| `PGADMIN_EMAIL` | pgadmin | Correo de acceso a pgAdmin. |
| `PGADMIN_PASSWORD` | pgadmin | Contraseña de acceso a pgAdmin. |
| `JUPYTER_TOKEN` | jupyter | Contraseña de acceso a Jupyter Lab. |

**Cambiar contraseñas después del primer arranque.** PostgreSQL y pgAdmin leen su contraseña inicial **solo la primera vez**, cuando su volumen está vacío. Si cambias el `.env` después, la contraseña guardada en el volumen sigue siendo la anterior y el acceso falla. Para empezar de cero con valores nuevos:

```bash
docker compose down -v
docker compose up -d --build
```

El parámetro `-v` borra los volúmenes, así que **se pierden los datos guardados**. Es aceptable en un entorno de pruebas, pero no si hay información que quieras conservar. El token de Jupyter es la excepción: cambia con solo recrear el contenedor (`docker compose up -d jupyter`).

**Recomendación para las contraseñas.** Evita espacios, comillas y los símbolos `#`, `$`, `@`, `:` y `/`. Compose interpreta algunos de ellos y otros rompen la URL de conexión que usa el notebook de Jupyter.

Hay dos formas en que Compose usa este archivo:

| Mecanismo | Dónde aparece | Qué hace |
|---|---|---|
| `env_file: .env` | `postgres`, `api`, `jupyter` | Inyecta **todas** las variables dentro del contenedor. |
| `${VARIABLE}` | `pgadmin`, `jupyter` (token) | Compose reemplaza el valor **antes** de crear el contenedor. |

**Verificación.** Comprueba que Compose lee bien las variables sin levantar nada:

```bash
docker compose config
```

Muestra el archivo ya con los valores sustituidos. Si falta una variable, Compose avisa con una advertencia como `The "PGADMIN_EMAIL" variable is not set`.

### 5.2 Dockerfiles

**Qué se hace.** Se describe cómo construir las imágenes de la API y de Jupyter. Nginx, PostgreSQL y pgAdmin usan imágenes oficiales sin modificar.

**Por qué.** Se necesita un Dockerfile cuando hay que instalar dependencias propias.

**`api/Dockerfile`:**

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
EXPOSE 3000
CMD ["node", "index.js"]
```

| Instrucción | Explicación |
|---|---|
| `FROM node:20-alpine` | Imagen base: Node.js 20 sobre Alpine Linux, una distribución muy liviana. |
| `WORKDIR /app` | Carpeta de trabajo dentro del contenedor. |
| `COPY package*.json ./` | Copia **primero** solo las dependencias. |
| `RUN npm install --omit=dev` | Instala dependencias de producción. |
| `COPY . .` | Copia el resto del código. |
| `EXPOSE 3000` | Documenta el puerto en el que escucha la aplicación. No lo publica al exterior. |
| `CMD [...]` | Comando que se ejecuta al iniciar el contenedor. |

> **Por qué se copia `package.json` antes que el código.** Docker guarda cada instrucción en una *capa* con caché. Si solo cambias `index.js`, la capa de `npm install` se reutiliza y la construcción es mucho más rápida.

El archivo `api/.dockerignore` contiene `node_modules`. Evita copiar a la imagen las dependencias del equipo anfitrión.

**`jupyter/Dockerfile`:**

```dockerfile
FROM quay.io/jupyter/base-notebook:latest
RUN pip install --no-cache-dir pandas sqlalchemy psycopg2-binary matplotlib
```

Parte de la imagen oficial de Jupyter y añade las librerías para analizar datos y conectarse a PostgreSQL.

**Verificación.** Construye las imágenes (la primera vez tarda varios minutos):

```bash
docker compose build
```

```text
 => [api] exporting to image
 => [jupyter] exporting to image
```

Luego `docker images` debe listar las imágenes del proyecto.

### 5.3 El archivo `docker-compose.yml`

**Qué se hace.** Se declaran los seis servicios, su red y sus volúmenes en un solo archivo.

**Por qué.** Con un solo comando (`docker compose up -d`) se levanta todo el entorno de forma reproducible. Cualquier compañero obtiene exactamente el mismo resultado.

El archivo, por bloques:

```yaml
services:
  nginx:
    image: nginx:alpine
    container_name: nginx
    ports:
      - "80:80"
    volumes:
      - ./nginx/html:/usr/share/nginx/html:ro
      - ./nginx/nginx.conf:/etc/nginx/conf.d/default.conf:ro
    networks:
      - red_entorno
    restart: unless-stopped
```

| Clave | Explicación |
|---|---|
| `image` | Imagen que se descarga de Docker Hub. |
| `container_name` | Nombre fijo del contenedor (facilita `docker logs nginx`). |
| `ports: "80:80"` | Formato `PUERTO_HOST:PUERTO_CONTENEDOR`. |
| `volumes` con `:ro` | Monta archivos de tu equipo dentro del contenedor, en **solo lectura**. |
| `networks` | A qué red virtual se conecta. |
| `restart: unless-stopped` | Se reinicia solo si falla o si se reinicia Docker, salvo que lo detengas tú. |

```yaml
  postgres:
    image: postgres:16
    container_name: postgres
    env_file: .env
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - red_entorno
    restart: unless-stopped
```

Puntos clave:

- `pgdata:/var/lib/postgresql/data` es un **volumen con nombre**. Aquí PostgreSQL guarda los datos, y por eso sobreviven aunque borres el contenedor.
- Cualquier archivo `.sql` dentro de `/docker-entrypoint-initdb.d/` se ejecuta automáticamente **solo la primera vez**, cuando el volumen está vacío.
- `healthcheck` ejecuta `pg_isready` cada 10 segundos para saber si la base está lista para recibir conexiones. El `$$` doble evita que *Compose* intente reemplazar la variable: así la resuelve el shell **dentro** del contenedor.

```yaml
  api:
    build: ./api
    container_name: api
    env_file: .env
    depends_on:
      postgres:
        condition: service_healthy
    networks:
      - red_entorno
    restart: unless-stopped
```

- `build: ./api` construye la imagen con el Dockerfile de esa carpeta.
- `depends_on` con `service_healthy` hace que la API **espere** a que PostgreSQL esté realmente listo, no solo iniciado. Sin esto, la API podría arrancar antes que la base y fallar.
- No tiene `ports`: solo es accesible desde la red interna (y por nginx).

```yaml
  pgadmin:
    image: dpage/pgadmin4
    container_name: pgadmin
    environment:
      PGADMIN_DEFAULT_EMAIL: ${PGADMIN_EMAIL}
      PGADMIN_DEFAULT_PASSWORD: ${PGADMIN_PASSWORD}
    ports:
      - "5050:80"
    volumes:
      - pgadmin_data:/var/lib/pgadmin
    depends_on:
      postgres:
        condition: service_healthy
    networks:
      - red_entorno
    restart: unless-stopped

  jupyter:
    build: ./jupyter
    container_name: jupyter
    env_file: .env
    environment:
      JUPYTER_TOKEN: ${JUPYTER_TOKEN}
    ports:
      - "8888:8888"
    volumes:
      - ./jupyter/notebooks:/home/jovyan/work
    depends_on:
      postgres:
        condition: service_healthy
    networks:
      - red_entorno
    restart: unless-stopped

  monitor:
    build: ./monitor
    container_name: monitor
    pid: "host"
    networks:
      - red_entorno
    restart: unless-stopped

networks:
  red_entorno:
    driver: bridge

volumes:
  pgdata:
  pgadmin_data:
```

- pgAdmin escucha en el puerto 80 dentro del contenedor, pero se publica en el **5050** del anfitrión porque el 80 ya lo usa nginx.
- Jupyter monta `./jupyter/notebooks` en `/home/jovyan/work`. Los notebooks que crees quedan guardados en tu carpeta del proyecto.
- `monitor` se construye desde `./monitor` y, como la API, no publica puertos: nginx la expone en `/monitor/`. Con `pid: "host"` comparte el espacio de procesos del anfitrión (ver 6.6).

**Verificación de sintaxis:**

```bash
docker compose config --quiet && echo "YAML válido"
```

```text
YAML válido
```

### 5.4 Redes de Docker

**Qué se hace.** Se define una red tipo *bridge* llamada `red_entorno` y se conectan a ella todos los servicios.

**Por qué.** Dentro de una red definida por el usuario, Docker incluye un **DNS interno**: los contenedores se encuentran entre sí por su nombre de servicio, sin necesitar direcciones IP.

```bash
docker network ls
docker network inspect sistemas-operativos-docker_red_entorno
```

```text
NETWORK ID     NAME                                  DRIVER    SCOPE
a1b2c3d4e5f6   bridge                                bridge    local
f6e5d4c3b2a1   host                                  host      local
1a2b3c4d5e6f   none                                  null      local
9f8e7d6c5b4a   sistemas-operativos-docker_red_entorno   bridge    local
```

> **Nombres con prefijo.** Compose antepone el nombre del proyecto (por defecto, el nombre de la carpeta en minúsculas) a las redes y volúmenes. Por eso `red_entorno` aparece como `sistemas-operativos-docker_red_entorno`.

### 5.5 Exposición de puertos

Hay que distinguir tres casos:

| Caso | Sintaxis | Quién puede acceder |
|---|---|---|
| Puerto publicado | `ports: "5050:80"` | Tu navegador en Windows (`localhost:5050`) y los contenedores. |
| Puerto solo declarado | `EXPOSE 3000` | Solo documentación. Los contenedores de la misma red lo alcanzan igual. |
| Sin puerto | (nada) | Solo los contenedores de la misma red. |

La API se alcanza desde nginx por la red interna, aunque no tenga `ports`.

### 5.6 Comunicación entre contenedores

Regla de oro: **dentro de la red, usa el nombre del servicio; desde Windows, usa `localhost`.**

| Desde | Hacia | Dirección correcta |
|---|---|---|
| Navegador en Windows | nginx | `http://localhost` |
| nginx | API | `http://api:3000` |
| API | PostgreSQL | `postgres:5432` |
| pgAdmin | PostgreSQL | `postgres:5432` |
| Jupyter | PostgreSQL | `postgres:5432` |

Dentro de un contenedor, `localhost` significa **ese mismo contenedor**. Este es el error más frecuente al empezar con Docker, y lo verás de nuevo en pgAdmin.

---

## 6. Configuración de cada servicio

Antes de configurar cada servicio, levanta el entorno completo:

```bash
docker compose up -d
```

- `up` crea e inicia los contenedores.
- `-d` (*detached*) los deja corriendo en segundo plano y te devuelve la terminal.

```text
[+] Running 8/8
 ✔ Network sistemas-operativos-docker_red_entorno  Created
 ✔ Volume "sistemas-operativos-docker_pgdata"      Created
 ✔ Container postgres                              Healthy
 ✔ Container nginx                                 Started
 ✔ Container api                                   Started
 ✔ Container pgadmin                               Started
 ✔ Container jupyter                               Started
 ✔ Container monitor                               Started
```

```bash
docker ps
```

```text
CONTAINER ID   IMAGE          ...   STATUS                    PORTS                    NAMES
xxxxxxxxxxxx   monitor-...          Up 1 minute               8000/tcp                 monitor
xxxxxxxxxxxx   jupyter-...          Up 1 minute               0.0.0.0:8888->8888/tcp   jupyter
xxxxxxxxxxxx   dpage/pgadmin4       Up 1 minute               0.0.0.0:5050->80/tcp     pgadmin
xxxxxxxxxxxx   api-...              Up 1 minute               3000/tcp                 api
xxxxxxxxxxxx   nginx:alpine         Up 1 minute               0.0.0.0:80->80/tcp       nginx
xxxxxxxxxxxx   postgres:16          Up 1 minute (healthy)     0.0.0.0:5432->5432/tcp   postgres
```

La primera vez, Docker descarga las imágenes y puede tardar. Todos los contenedores deben figurar como `Up`, y PostgreSQL como `(healthy)`.

### 6.1 Servidor web (Nginx)

**Qué se hace.** Nginx sirve una página estática con la información de los integrantes y funciona como proxy hacia la API.

**Por qué.** Separa el contenido estático de la lógica de la aplicación, y deja un único punto de entrada.

El archivo `nginx/nginx.conf`:

```nginx
server {
    listen 80;
    server_name localhost;

    root /usr/share/nginx/html;
    index index.html;

    # DNS interno de Docker: permite que nginx arranque aunque
    # algún servicio destino aún no exista.
    resolver 127.0.0.11 valid=10s;

    location / {
        try_files $uri $uri/ =404;
    }

    # API Node.js: http://localhost/api/...
    location /api/ {
        set $api_upstream http://api:3000;
        rewrite ^/api/(.*)$ /$1 break;
        proxy_pass $api_upstream;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

| Parte | Explicación |
|---|---|
| `root` / `index` | Carpeta y archivo que se sirven por defecto (`nginx/html/index.html`). |
| `resolver 127.0.0.11` | Servidor DNS interno de Docker. Resuelve `api` al momento de cada petición. |
| `set $api_upstream` | Guardar el destino en una variable obliga a nginx a resolverlo en cada petición, y no al arrancar. |
| `rewrite ^/api/(.*)$ /$1` | Quita el prefijo `/api`: la petición a `/api/salud` llega a la API como `/salud`. |
| `proxy_pass` | Reenvía la petición a la API. |

La página `nginx/html/index.html` muestra una tarjeta por integrante (nombre, código y rol). Si cambias un integrante, edita ese archivo y recarga el navegador, ya que está montado como volumen.

**Resultado esperado.** Al abrir http://localhost en el navegador de Windows se ve la página con los integrantes.

**Verificación:**

```bash
# Muestra solo los encabezados de la respuesta
curl -I http://localhost
```

```text
HTTP/1.1 200 OK
Server: nginx/1.27.x
Content-Type: text/html
```

```bash
# Valida la sintaxis de la configuración dentro del contenedor
docker exec nginx nginx -t
```

```text
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

Para aplicar cambios en `nginx.conf` sin tumbar el contenedor:

```bash
docker exec nginx nginx -s reload
```

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| `Bind for 0.0.0.0:80 failed: port is already allocated` | Otro programa de Windows usa el puerto 80. | Cambia el mapeo a `"8080:80"` y accede por `http://localhost:8080`. |
| `502 Bad Gateway` en `/api/` *(ocurrió durante la construcción)* | Justo después de `docker compose up`, nginx ya está listo pero Node todavía está arrancando y no hay a quién reenviar la petición. También ocurre si el contenedor `api` se detuvo. | Espera unos 10 segundos y repite. Si sigue, `docker logs api` y `docker compose up -d api`. |
| La página muestra cambios viejos | Caché del navegador. | Recarga forzada con `Ctrl + F5`. |

### 6.2 PostgreSQL

**Qué se hace.** Se crea la base de datos, el usuario principal y un usuario de solo lectura, y se garantiza que los datos persistan.

**Por qué.** Es la fuente de datos que consumen la API, pgAdmin y Jupyter.

**Base de datos y usuario principal.** La imagen oficial los crea automáticamente con las variables `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` del `.env`.

**Tablas y usuario adicional.** El archivo `postgres/init.sql` se ejecuta **solo la primera vez**:

```sql
CREATE TABLE IF NOT EXISTS integrantes (
    id      SERIAL PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL,
    codigo  VARCHAR(20),
    rol     VARCHAR(100)
);

INSERT INTO integrantes (nombre, codigo, rol) VALUES
    ('Andrés David Perea Ríos', '2559770', 'Base e infraestructura'),
    ('Santiago Romero Restrepo', '2559949', 'Servicios de datos y desarrollo'),
    ('Jhon Kennedy Isaza Velez', '2559887', 'App de monitoreo');

-- Usuario de solo lectura (ejemplo de gestión de usuarios y permisos)
CREATE ROLE lector WITH LOGIN PASSWORD 'lector_pass';
GRANT CONNECT ON DATABASE entorno_db TO lector;
GRANT USAGE ON SCHEMA public TO lector;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO lector;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO lector;
```

El usuario `lector` aplica el **principio de mínimo privilegio**: puede consultar datos, pero no modificarlos.

**Resultado esperado.** La tabla `integrantes` existe con tres filas, y existen dos usuarios: `admin` (todos los permisos) y `lector` (solo consulta).

**Verificación:**

```bash
# Comprueba que PostgreSQL acepta conexiones
docker exec postgres pg_isready
```

```text
/var/run/postgresql:5432 - accepting connections
```

```bash
# Abre una consulta SQL dentro del contenedor.
# Se usa sh -c con comillas simples para que las variables las lea el contenedor.
docker exec -it postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT * FROM integrantes;"'
```

```text
 id |          nombre          | codigo  |               rol
----+--------------------------+---------+----------------------------------
  1 | Andrés David Perea Ríos  | 2559770 | Base e infraestructura
  2 | Santiago Romero Restrepo | 2559949 | Servicios de datos y desarrollo
  3 | Jhon Kennedy Isaza Velez | 2559887 | App de monitoreo
(3 rows)
```

Para listar los usuarios (roles) existentes:

```bash
docker exec -it postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\du"'
```

Comprobar que `lector` no puede escribir:

```bash
docker exec -it postgres psql -U lector -d entorno_db -c "INSERT INTO integrantes (nombre) VALUES ('Prueba');"
```

```text
ERROR:  permission denied for table integrantes
```

> Ese error es el **resultado correcto**: demuestra que los permisos funcionan. Por el socket local del contenedor, `psql` normalmente no pide contraseña; la contraseña se valida en las conexiones por red (API, pgAdmin y Jupyter).

**Persistencia de datos.** Los datos viven en el volumen `pgdata`, no dentro del contenedor. Para comprobarlo:

```bash
# 1. Inserta una fila de prueba
docker exec -it postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "INSERT INTO integrantes (nombre) VALUES ('"'"'Prueba persistencia'"'"');"'

# 2. Elimina el contenedor (NO el volumen) y créalo de nuevo
docker compose down
docker compose up -d

# 3. Consulta: la fila de prueba debe seguir ahí
docker exec -it postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT * FROM integrantes;"'
```

La fila sigue existiendo aunque el contenedor se destruyó. Para eliminarla:

```bash
docker exec -it postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM integrantes WHERE nombre = '"'"'Prueba persistencia'"'"';"'
```

```bash
docker volume ls
```

```text
DRIVER    VOLUME NAME
local     sistemas-operativos-docker_pgadmin_data
local     sistemas-operativos-docker_pgdata
```

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| Cambié `init.sql` o `.env` y no pasó nada | PostgreSQL solo los aplica con el volumen vacío. | `docker compose down -v` borra los volúmenes y reinicia desde cero. **Destruye los datos.** |
| `password authentication failed` tras cambiar la contraseña en `.env` | El volumen conserva la contraseña anterior. | Igual que arriba, o cambia la contraseña con `ALTER USER`. |
| `FATAL: database "..." does not exist` | El nombre de la base no coincide con el `.env`. | Revisa `POSTGRES_DB` y vuelve a crear el volumen. |

### 6.3 Servidor de aplicaciones Node.js (API con Express)

**Qué se hace.** Se crea una API sencilla con Express. Responde en JSON y consulta la base de datos PostgreSQL.

**Por qué.** Así se ve cómo trabajan juntas las tres piezas del entorno: el navegador hace la petición, la API la atiende y PostgreSQL guarda los datos.

La API está en la carpeta `api/` y tiene cuatro archivos: `package.json` (las librerías `express` y `pg`), `index.js` (el servidor), `Dockerfile` y `.dockerignore`. Los dos últimos se explican en la sección 5.2.

El archivo `api/index.js`:

```javascript
const express = require('express');
const { Pool } = require('pg');

const app = express();
const puerto = process.env.PORT || 3000;

const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  port: 5432,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB
});

app.get('/', (req, res) => {
  res.json({ mensaje: 'La API está funcionando', hora: new Date() });
});

app.get('/salud', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ api: 'ok', base_de_datos: 'ok' });
  } catch (error) {
    res.status(500).json({ api: 'ok', base_de_datos: 'sin conexión' });
  }
});

app.get('/integrantes', async (req, res) => {
  try {
    const resultado = await pool.query('SELECT * FROM integrantes ORDER BY id');
    res.json(resultado.rows);
  } catch (error) {
    res.status(500).json({ error: 'No se pudo consultar la base de datos' });
  }
});

app.listen(puerto, () => console.log(`API escuchando en el puerto ${puerto}`));
```

Cosas que conviene notar:

- Para llegar a la base de datos se usa `postgres` como host. Es el nombre del servicio en el compose, no `localhost`.
- El usuario, la contraseña y el nombre de la base salen del `.env`, no están escritos en el código.
- `Pool` guarda varias conexiones abiertas y las reutiliza, en lugar de abrir una nueva en cada petición.
- La ruta `/salud` sirve para comprobar rápido que la API y la base de datos responden.

| Ruta | Qué hace |
|---|---|
| `GET /` | Devuelve un mensaje de bienvenida en JSON. |
| `GET /salud` | Comprueba que la API logra conectarse a PostgreSQL. |
| `GET /integrantes` | Devuelve las filas de la tabla `integrantes`. |

**Resultado esperado.** Las tres rutas responden en JSON a través de Nginx.

**Verificación.** Se puede hacer desde Ubuntu o desde el navegador de Windows:

```bash
curl http://localhost/api/
```

```json
{"mensaje":"La API está funcionando","hora":"2026-12-02T21:30:00.000Z"}
```

La hora cambia en cada petición.

```bash
curl http://localhost/api/salud
```

```json
{"api":"ok","base_de_datos":"ok"}
```

```bash
curl http://localhost/api/integrantes
```

```json
[{"id":1,"nombre":"Andrés David Perea Ríos","codigo":"2559770","rol":"Base e infraestructura"},{"id":2,"nombre":"Santiago Romero Restrepo","codigo":"2559949","rol":"Servicios de datos y desarrollo"},{"id":3,"nombre":"Jhon Kennedy Isaza Velez","codigo":"2559887","rol":"App de monitoreo"}]
```

> **Lo que pasó al probarla.** Si justo después de `docker compose up` sale un `502`, es normal: la API todavía está arrancando. Basta con esperar unos segundos y repetir. Si `/salud` responde `sin conexión`, la API arrancó pero no pudo hablar con PostgreSQL, así que se revisan las credenciales del `.env` y `docker logs api`. También se puede abrir http://localhost/api/integrantes directamente en el navegador.

![Respuesta JSON de la API con los integrantes](capturas/api-integrantes.png)

Para ver los registros de la API:

```bash
docker logs api
```

```text
API escuchando en el puerto 3000
```

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| `{"api":"ok","base_de_datos":"sin conexión"}` | Las credenciales no coinciden o la base todavía no está lista. | Revisa el `.env` y `docker compose logs postgres`. |
| `getaddrinfo ENOTFOUND postgres` en los logs | La API no está en la misma red o el servicio se llama distinto. | Verifica `networks` y el nombre del servicio. |
| `502 Bad Gateway` *(ocurrió durante la construcción)* | La API aún está arrancando o el contenedor `api` se detuvo. | Espera unos 10 segundos. Si sigue, mira `docker compose logs api`, corrige el error y ejecuta `docker compose up -d --build api`. |
| Cambié `index.js` y no se nota | La imagen se construyó con el código anterior. | `docker compose up -d --build api`. |

### 6.4 pgAdmin 4

**Qué se hace.** Se entra a la página de administración de PostgreSQL y se registra el servidor de la base de datos.

**Por qué.** Con pgAdmin se pueden ver las tablas, hacer consultas y manejar usuarios sin escribir todo por comandos.

**Acceso.** El correo y la contraseña son `PGADMIN_EMAIL` y `PGADMIN_PASSWORD` del `.env`.

1. Abre http://localhost:5050
2. Escribe el correo y la contraseña del `.env`.

> pgAdmin pide un correo con un dominio válido. Con dominios como `.local` el contenedor puede fallar al iniciar, por eso el ejemplo usa `entorno.com` y no algo como `admin@local`.

**Resultado esperado.** Se abre el panel de pgAdmin con el árbol de servidores vacío a la izquierda. La primera vez el contenedor se demora unos segundos en arrancar. Si la página no abre, `docker logs pgadmin` muestra el error.

**Persistencia.** El volumen `pgadmin_data` guarda la configuración (por ejemplo, los servidores registrados). Así no hay que registrar el servidor cada vez que se apaga el contenedor. Igual que en PostgreSQL, la contraseña inicial solo se aplica cuando ese volumen está vacío.

**Registro del servidor PostgreSQL:**

1. Clic derecho en **Servers** → **Register** → **Server…**
2. En la pestaña **General**, *Name* = `postgres-entorno` (puede ser cualquier nombre).
3. En la pestaña **Connection**:

| Campo | Valor | Motivo |
|---|---|---|
| Host name/address | **`postgres`** | Es el nombre del servicio en la red de Docker. |
| Port | `5432` | Puerto interno de PostgreSQL. |
| Maintenance database | valor de `POSTGRES_DB` | Base a la que se conecta al inicio. |
| Username | valor de `POSTGRES_USER` | Usuario principal. |
| Password | valor de `POSTGRES_PASSWORD` | Contraseña del `.env`. |

4. Marca **Save password** y pulsa **Save**.

> **No uses `localhost` como host.** pgAdmin corre en su propio contenedor, y para él `localhost` es el mismo pgAdmin, no PostgreSQL. Hay que usar `postgres`.

**Validación de la conexión:**

1. Despliega **Servers → postgres-entorno → Databases → (tu base) → Schemas → public → Tables**.
2. Debe aparecer la tabla `integrantes`.
3. Clic derecho → **View/Edit Data → All Rows**. Se ven los tres integrantes.
4. Opcional: en **Tools → Query Tool** ejecuta `SELECT * FROM integrantes;`.

![pgAdmin mostrando la tabla integrantes](capturas/pgadmin-tabla.png)

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| `Connection refused` / `could not connect to server` | Se usó `localhost` como host. | Cambia el host a `postgres`. |
| `password authentication failed` | La contraseña no es la del volumen que ya existe. | Usa la contraseña con la que se creó el volumen (ver 6.2). |
| El contenedor `pgadmin` se reinicia solo | El correo de `PGADMIN_EMAIL` no es válido. | Usa un correo con dominio válido y ejecuta `docker compose up -d`. |
| La página tarda en cargar | Es el primer arranque de pgAdmin. | Espera un minuto y revisa `docker logs pgadmin`. |

### 6.5 Jupyter Lab

**Qué se hace.** Se levanta un contenedor con Jupyter Lab y las librerías para trabajar con datos, conectado a PostgreSQL.

**Por qué.** Permite consultar y analizar los datos de la base con Python desde el navegador, sin instalar nada en Windows.

**Configuración del contenedor.** Está explicada en las secciones 5.2 y 5.3. En resumen:

- La imagen sale de `quay.io/jupyter/base-notebook` y le agregamos `pandas`, `sqlalchemy`, `psycopg2-binary` y `matplotlib`.
- `JUPYTER_TOKEN` es la contraseña de acceso.
- La carpeta `./jupyter/notebooks` está conectada con `/home/jovyan/work`, así que los notebooks quedan guardados en el proyecto.

**Acceso desde el navegador:**

1. Abre http://localhost:8888
2. Escribe el token (`JUPYTER_TOKEN` del `.env`) cuando lo pida.
3. Entra a la carpeta **work**, que es donde están los notebooks.

También se puede entrar directo con `http://localhost:8888/?token=TU_TOKEN`.

**Ejecución de un notebook.** El archivo `jupyter/notebooks/consulta_integrantes.ipynb` tiene este código:

```python
import os
import pandas as pd
from sqlalchemy import create_engine

usuario = os.environ['POSTGRES_USER']
clave = os.environ['POSTGRES_PASSWORD']
base = os.environ['POSTGRES_DB']

motor = create_engine(f"postgresql+psycopg2://{usuario}:{clave}@postgres:5432/{base}")
pd.read_sql("SELECT * FROM integrantes", motor)
```

Lo que hace: toma las credenciales de las variables de entorno, se conecta a `postgres:5432` (otra vez por el nombre del servicio) y muestra el resultado de la consulta como una tabla de `pandas`.

Para crearlo y ejecutarlo:

1. Dentro de la carpeta `work`, crea un notebook nuevo con el kernel **Python 3**.
2. Pega el código en una celda.
3. Ejecútala con `Shift + Enter` (o **Run → Run All Cells**).
4. Guarda con `Ctrl + S` como `consulta_integrantes.ipynb`. Debe aparecer en `jupyter/notebooks/` del proyecto.

La URL de conexión lleva `postgresql+psycopg2://` a propósito, porque `psycopg2-binary` es el driver que instala el Dockerfile.

**Resultado esperado.** Debajo de la celda aparece una tabla con los tres integrantes.

![Notebook de Jupyter consultando PostgreSQL](capturas/jupyter-notebook.png)

**Verificación desde la terminal:**

```bash
docker logs jupyter
docker exec jupyter pip list | grep -i -E "pandas|sqlalchemy|psycopg2"
```

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| Pide el token y no lo acepta | El token no es el del `.env` actual o el navegador guarda una sesión anterior. | Revisa el `.env` y ejecuta `docker compose up -d jupyter`. Prueba en una ventana privada o borra las cookies de `localhost`. |
| `KeyError: 'POSTGRES_USER'` | El contenedor no recibió las variables. | Verifica que el servicio tenga `env_file: .env`. |
| `could not translate host name "postgres"` | Jupyter no está en la red del proyecto. | Revisa `networks` del servicio `jupyter`. |
| `ModuleNotFoundError: No module named 'psycopg'` *(ocurrió durante la construcción)* | La URL apuntaba al driver `psycopg` (versión 3), pero la imagen instala `psycopg2-binary`. | Escribe el driver en la URL: `postgresql+psycopg2://...` |
| `ModuleNotFoundError` con otra librería | La imagen se construyó sin ella. | Agrégala al Dockerfile y ejecuta `docker compose up -d --build jupyter`. |
| Jupyter no puede guardar en `work` | La carpeta `jupyter/notebooks` es de otro usuario (Jupyter corre con el usuario 1000). | `sudo chown -R 1000:1000 jupyter/notebooks` |

---

### 6.6 App de monitoreo de recursos (Flask + psutil)

**Qué se hace.** Se despliega una aplicación web que muestra en tiempo real el uso de CPU, memoria, disco, red y los procesos que más consumen. El backend es Python (Flask + `psutil`) y el frontend es una página HTML con barras y gráficas que se actualiza sola cada 2 segundos.

**Por qué.** Es el punto 2 del laboratorio: monitorear recursos del sistema operativo desde un contenedor. Flask se eligió por ser pequeño y fácil de entender; `psutil` lee la información del sistema (CPU, RAM, disco, procesos) de forma portable. Nginx la expone en `/monitor/`, igual que a la API en `/api/`, de modo que el entorno sigue teniendo una sola puerta de entrada.

> **Importante.** Dentro de un contenedor, `psutil` mide la **máquina virtual de Linux (WSL2) o el anfitrión Linux**, no todo Windows. Los valores de CPU y RAM corresponden a lo que ese Linux tiene asignado. Además, gracias a `pid: "host"` (ver más abajo), la tabla de procesos muestra los procesos de ese Linux y no solo los del contenedor.

#### Estructura

```text
monitor/
├── Dockerfile
├── .dockerignore
├── requirements.txt
├── app.py              # Backend Flask + psutil
└── static/
    └── index.html      # Frontend (HTML + CSS + JS)
```

#### Backend: `monitor/app.py`

Expone tres rutas:

| Ruta | Respuesta |
|---|---|
| `/` | La página `static/index.html`. |
| `/stats` | JSON con CPU (total y por núcleo), RAM, swap, disco, red y los 5 procesos con más consumo. |
| `/salud` | `{"estado": "ok"}`, útil para comprobar que el servicio vive. |

El código completo está en `monitor/app.py` del repositorio. Dos detalles que conviene entender:

- `psutil.cpu_percent()` mide el uso **entre dos llamadas**. La primera siempre da 0, por eso se "calienta" una vez al arrancar.
- La velocidad de red se calcula restando los contadores de bytes entre dos consultas y dividiendo por el tiempo transcurrido.

#### Frontend: `monitor/static/index.html`

Una sola página con tarjetas (CPU, RAM, disco, red), una barra por núcleo y una tabla de procesos. Cada 2 segundos llama a `stats` con `fetch`. Las barras cambian de color: verde (menos de 60 %), amarillo (60-85 %) y rojo (más de 85 %).

> **Detalle clave: la ruta es relativa.** El código usa `fetch("stats")` y **no** `fetch("/stats")`. Como nginx sirve la app bajo `/monitor/`, la ruta relativa se resuelve a `/monitor/stats`; con la barra inicial el navegador pediría `/stats` y nginx devolvería 404.

#### Dockerfile: `monitor/Dockerfile`

```dockerfile
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN useradd --create-home appuser
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=appuser:appuser . .
USER appuser
EXPOSE 8000
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--workers", "1", "--threads", "4", "app:app"]
```

| Línea | Explicación |
|---|---|
| `python:3.12-slim` | Imagen oficial de Python, liviana. |
| `COPY requirements.txt` antes del código | Docker guarda en caché la instalación de dependencias; si solo cambias `app.py`, no se reinstalan. |
| `useradd` + `USER appuser` | El proceso corre sin privilegios de root (buena práctica de seguridad). |
| `COPY --chown=appuser:appuser` | Deja los archivos a nombre del usuario que ejecuta la app. Sin esto, si en tu equipo los archivos tienen permisos restrictivos (por ejemplo `600`), `appuser` no puede leer `app.py`. *(Ocurrió durante la construcción.)* |
| `gunicorn` | Servidor de producción para Flask. Se usa **1 worker** porque `psutil` guarda estado entre llamadas (CPU y red) y varios procesos darían lecturas inconsistentes. |
| Puerto `8000` | Es el que espera `nginx.conf` (`http://monitor:8000`). |

#### Integración en `docker-compose.yml`

Se agrega el servicio debajo de `jupyter`, dentro de `services:`:

```yaml
  monitor:
    build: ./monitor
    container_name: monitor
    pid: "host"
    networks:
      - red_entorno
    restart: unless-stopped
```

No tiene `ports`: igual que la API, solo se accede a través de nginx. La ruta `/monitor/` ya está definida en `nginx/nginx.conf` y quita el prefijo con `rewrite`, así que no se modifica.

**`pid: "host"`.** Por defecto cada contenedor tiene su propio espacio de procesos y solo vería los suyos (`gunicorn`). Con esta opción el contenedor comparte el espacio de procesos del anfitrión, y la tabla del panel muestra los procesos reales del sistema. Es una decisión de compromiso: el contenedor pierde parte del aislamiento (puede ver, aunque no controlar, los procesos del anfitrión), lo cual es aceptable en un laboratorio, pero en producción conviene evitarlo o usar un agente de monitoreo dedicado.

En `nginx/html/index.html` se agrega un enlace a `/monitor/` (con la barra final).

#### Construir y levantar

```bash
# Valida la sintaxis del compose
docker compose config --quiet && echo "YAML válido"

# Construye la imagen y levanta solo este servicio
docker compose up -d --build monitor
```

```text
[+] Running 1/1
 ✔ Container monitor  Started
```

**Resultado esperado.** Al abrir http://localhost/monitor/ se ve el panel con los valores actualizándose.

**Verificación:**

```bash
docker ps --filter name=monitor
curl http://localhost/monitor/salud
curl http://localhost/monitor/stats
docker logs monitor --tail 20
```

```text
{"estado":"ok"}
```

Para ver que el panel reacciona, genera carga dentro del contenedor y observa subir la CPU:

```bash
docker exec -it monitor python -c "while True: pass"
```

(Detén con `Ctrl + C`.)

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| `404` en http://localhost/monitor | Falta la barra final. | Entra por `http://localhost/monitor/`. |
| La página carga pero dice "No se pudo obtener datos: HTTP 404" | El JavaScript usa `/stats` en vez de `stats`. | Usa ruta relativa en `fetch`. |
| `502 Bad Gateway` en `/monitor/` | El contenedor `monitor` no está corriendo o aún arranca. | `docker ps -a`, `docker logs monitor` y `docker compose up -d monitor`. |
| `Cannot connect to the Docker daemon` | Docker no está activo. | `sudo systemctl start docker`. |
| `permission denied ... docker.sock` | El usuario no está en el grupo `docker`. | `sudo usermod -aG docker $USER`, y cerrar sesión y volver a entrar. |
| Los cambios en `app.py` no se ven | La imagen no se reconstruyó. | `docker compose up -d --build monitor`. |
| El contenedor `monitor` queda en `Restarting` y `docker logs monitor` muestra `PermissionError: [Errno 13] Permission denied: '/app/app.py'` *(ocurrió durante la construcción)* | Los archivos se copiaron a la imagen con permisos que `appuser` no puede leer. | Usar `COPY --chown=appuser:appuser . .` en el Dockerfile (ya incluido) y, si hace falta, `chmod -R a+rX monitor/` en el anfitrión; luego `docker compose up -d --build monitor`. |
| CPU siempre en 0 % al abrir | Primera lectura de `psutil`. | Se corrige solo en la siguiente actualización (2 s). |

**Buenas prácticas aplicadas:** imagen liviana, usuario sin privilegios, dependencias fijadas en `requirements.txt`, puerto no publicado al anfitrión y capa de dependencias separada del código para aprovechar la caché.

## 7. Administración del entorno

### 7.1 Comandos fundamentales

Todos se ejecutan desde Ubuntu, dentro de la carpeta del proyecto (los de `docker compose` necesitan estar donde está el `docker-compose.yml`).

| Comando | Qué hace |
|---|---|
| `docker ps` | Lista los contenedores en ejecución. Con `-a` incluye los detenidos. |
| `docker logs <contenedor>` | Muestra la salida del contenedor. Con `-f` la sigue en vivo; con `--tail 50` solo las últimas 50 líneas. |
| `docker exec -it <contenedor> <cmd>` | Ejecuta un comando dentro de un contenedor. `-i` mantiene la entrada abierta y `-t` asigna una terminal. |
| `docker network ls` | Lista las redes de Docker. |
| `docker volume ls` | Lista los volúmenes. |
| `docker compose up -d` | Crea e inicia todos los servicios en segundo plano. |
| `docker compose down` | Detiene y **elimina** los contenedores y la red. Los volúmenes se conservan. |

### 7.2 Reinicio de servicios

```bash
# Reiniciar un solo servicio
docker compose restart nginx

# Detener sin eliminar, y volver a iniciar
docker compose stop api
docker compose start api

# Reconstruir y recrear un servicio tras cambiar su Dockerfile o su código
docker compose up -d --build api
```

`restart` conserva el contenedor; `down` + `up` lo destruye y lo crea nuevo.

**Verificación:** `docker ps` y comprueba que la columna `STATUS` muestra un tiempo de actividad reciente (`Up 5 seconds`).

### 7.3 Inspección de contenedores

```bash
# Estadísticas de recursos en tiempo real (salir con Ctrl+C)
docker stats

# Una sola lectura, sin quedarse en pantalla
docker stats --no-stream

# Estado de los servicios del proyecto
docker compose ps

# Configuración completa de un contenedor (JSON)
docker inspect postgres

# Solo la IP del contenedor dentro de la red
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' postgres

# Procesos que corren dentro de un contenedor
docker top nginx

# Entrar a una terminal dentro del contenedor (salir con "exit")
docker exec -it api sh
```

```text
CONTAINER ID   NAME       CPU %   MEM USAGE / LIMIT     MEM %
xxxxxxxxxxxx   postgres   0.05%   30MiB / 7.7GiB        0.38%
xxxxxxxxxxxx   nginx      0.00%   4MiB / 7.7GiB         0.05%
```

**Sesión interactiva en PostgreSQL.** Abre `psql` dentro del contenedor. Cambia `admin` y `entorno_db` por los valores de tu `.env`:

```bash
docker exec -it postgres psql -U admin -d entorno_db
```

Dentro de `psql`: `\dt` lista las tablas, `SELECT * FROM integrantes;` consulta los datos y `\q` sale.

### 7.4 Validación de conectividad entre servicios

Se comprueba que los contenedores se ven entre sí por nombre.

```bash
# nginx -> api: pide la ruta de salud desde dentro del contenedor nginx
docker exec nginx wget -qO- http://api:3000/salud
```

```json
{"api":"ok","base_de_datos":"ok"}
```

```bash
# api -> postgres: comprueba la resolución del nombre y que responde
docker exec api getent hosts postgres
docker exec api ping -c 2 postgres

# PostgreSQL acepta conexiones
docker exec postgres pg_isready
```

```text
172.18.0.2      postgres
PING postgres (172.18.0.2): 56 data bytes
64 bytes from 172.18.0.2: seq=0 ttl=64 time=0.1 ms
64 bytes from 172.18.0.2: seq=1 ttl=64 time=0.1 ms
/var/run/postgresql:5432 - accepting connections
```

```bash
# Desde Windows: toda la cadena (navegador -> nginx -> api -> postgres)
curl http://localhost/api/salud
```

Si todos responden, el DNS interno y la red funcionan. Si uno falla:

1. `docker compose ps`: ¿está corriendo el servicio destino?
2. `docker network inspect sistemas-operativos-docker_red_entorno`: ¿aparecen ambos contenedores?
3. `docker compose logs <servicio>`: ¿qué error informa?

### 7.5 Administración básica del sistema

Docker consume recursos del equipo; conviene vigilarlos.

```bash
# Espacio en disco usado por imágenes, contenedores y volúmenes
docker system df

# Memoria y disco de Ubuntu
free -h
df -h

# Procesos que más consumen
top
```

Limpieza de recursos sin uso:

```bash
# Elimina contenedores detenidos, redes sin uso e imágenes "colgadas"
docker system prune
```

> **Cuidado:** `docker compose down -v` y `docker volume prune` **borran los datos** de los volúmenes. Úsalos solo cuando quieras reiniciar desde cero.

| Quiero... | Comando |
|---|---|
| Apagar el entorno conservando los datos | `docker compose down` |
| Apagar y borrar también los datos | `docker compose down -v` |
| Ver qué falló al arrancar | `docker compose logs --tail 50` |
| Reiniciar todo el entorno | `docker compose restart` |
| Pausar sin eliminar y reanudar | `docker compose stop` y luego `docker compose start` |
| Reiniciar solo la API sin reconstruirla | `docker compose restart api` |

---

## 8. Publicación en GitHub

### 8.1 Inicializar el repositorio Git

**Qué se hace.** Se convierte la carpeta del proyecto en un repositorio Git.

**Por qué.** Git guarda el historial de cambios y permite que varias personas trabajen sin pisarse.

```bash
cd ~/proyectos/Sistemas-Operativos-Docker
git init
git status
```

> Si trabajaste clonando el repositorio (sección 4.3), este paso ya está hecho: la carpeta `.git` existe.

### 8.2 `.gitignore`: qué no se sube

El archivo `.gitignore` del proyecto:

```text
# Secretos
.env

# Node / Python / Jupyter
node_modules/
__pycache__/
*.pyc
.ipynb_checkpoints/

# Sistema
.DS_Store
Thumbs.db
```

**Nunca subas `.env`.** Contiene contraseñas. Por eso el repositorio incluye `.env.example` como plantilla, con valores de ejemplo.

**Verificación:**

```bash
git status
```

El archivo `.env` **no** debe aparecer en la lista. Si aparece, revisa `.gitignore`.

### 8.3 Autenticación con GitHub

GitHub ya no acepta la contraseña de la cuenta para `git push`. Dos opciones:

**Opción A: llave SSH (recomendada).**

```bash
# Genera una llave; acepta la ruta por defecto
ssh-keygen -t ed25519 -C "tu_correo@ejemplo.com"

# Muestra la llave pública para copiarla
cat ~/.ssh/id_ed25519.pub
```

Cópiala en GitHub: **Settings → SSH and GPG keys → New SSH key**. Luego prueba:

```bash
ssh -T git@github.com
```

```text
Hi tu-usuario! You've successfully authenticated, but GitHub does not provide shell access.
```

**Opción B: token de acceso personal (PAT).** Se genera en **Settings → Developer settings → Personal access tokens** y se usa como contraseña cuando Git la pida por HTTPS.

### 8.4 Trabajo en equipo con ramas

El proyecto se desarrolla con una rama por persona, que luego se fusionan en `main`.

```bash
# Antes de empezar, trae lo último de main
git checkout main
git pull origin main

# Crea tu rama de trabajo
git checkout -b nombre-de-tu-rama

# ...haces cambios...

# Revisa qué cambió
git status
git diff

# Prepara y guarda los cambios con un mensaje claro
git add .
git commit -m "Agrega API Node.js, pgAdmin y Jupyter Lab"

# Sube tu rama a GitHub
git push -u origin nombre-de-tu-rama
```

Después, en GitHub aparece el botón **Compare & pull request**. Se crea el *Pull Request* y un compañero revisa antes de fusionar en `main`.

En este proyecto, por ejemplo, la Persona 2 trabajó en la rama `santiago-servicios` y la unió a `main` con un Pull Request. Una vez fusionado, los demás integrantes reciben los cambios con:

```bash
git checkout main
git pull
```

Antes del `git add .` conviene revisar con `git status` que el archivo `.env` no aparezca en la lista.

**Buenas prácticas de commits:**

- Mensajes cortos y descriptivos en presente: `Agrega página de integrantes`, no `cambios`.
- Un commit por cambio lógico.
- Antes de subir, ejecuta `git status` para confirmar que no se cuela ningún secreto.

**Errores comunes**

| Error | Causa | Solución |
|---|---|---|
| `rejected ... fetch first` | Hay cambios en GitHub que no tienes. | `git pull --rebase origin <rama>` y vuelve a `git push`. |
| `Permission denied (publickey)` | La llave SSH no está registrada. | Repite 8.3 y comprueba con `ssh -T git@github.com`. |
| Conflicto al fusionar | Dos personas editaron las mismas líneas. | Abre el archivo, resuelve las marcas `<<<<<<<`, luego `git add` y `git commit`. |
| `bash\r: No such file or directory` al ejecutar `verificar.sh` | Saltos de línea de Windows (CRLF). | `sed -i 's/\r$//' scripts/verificar.sh` |

### 8.5 README.md

El `README.md` es la portada del repositorio. Debe permitir que cualquier persona instale el entorno sin ayuda. Contenido requerido por el laboratorio:

1. **Descripción del proyecto.**
2. **Arquitectura del entorno** (diagrama y tabla de servicios, como en la sección 2).
3. **Requisitos previos.**
4. **Pasos de instalación**, empezando por `git clone` y `cp .env.example .env`.
5. **Capturas de pantalla.**
6. **Comandos utilizados.**

Buenas prácticas de documentación:

- Escribe los pasos como los ejecutaría alguien que **no conoce el proyecto**, y pruébalos tú en una carpeta limpia.
- Incluye siempre cómo verificar que funcionó (por ejemplo, "abre http://localhost y verás la página").
- Cita la guía: `Consulta la guía completa en docs/GUIA.md`.
- Mantén el README actualizado cuando cambie algo.

### 8.6 Evidencias y capturas

Las imágenes van en `docs/capturas/` y se enlazan con rutas relativas:

```markdown
![Descripción de la captura](docs/capturas/nombre.png)
```

Capturas sugeridas:

| Captura | Qué debe mostrar |
|---|---|
| Versiones | `docker --version`, `docker compose version`, `git --version`. |
| Contenedores | `docker ps` con todos los servicios `Up`. |
| Redes | `docker network ls` con `red_entorno`. |
| Volúmenes | `docker volume ls` con `pgdata` y `pgadmin_data`. |
| Nginx | La página con los integrantes en el navegador. |
| API | JSON de `/api/integrantes`. |
| pgAdmin | La tabla `integrantes` consultada. |
| Jupyter | El notebook con el resultado de la consulta. |
| Monitoreo | El panel en http://localhost/monitor/ con datos en vivo. |

---

## 9. Errores comunes y soluciones

Resumen de los errores más frecuentes. Los detalles de cada servicio están en su sección.

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Cannot connect to the Docker daemon` | Docker no está corriendo. | `sudo systemctl start docker` |
| `permission denied ... docker.sock` | Tu usuario no está en el grupo `docker`. | `sudo usermod -aG docker $USER` y `newgrp docker` |
| `docker: 'compose' is not a docker command` | Falta el plugin de Compose. | `sudo apt-get install docker-compose-plugin` |
| `port is already allocated` | El puerto del anfitrión está ocupado. | Cambia el mapeo (`"8080:80"`) o libera el puerto. Puedes ver quién lo usa con `sudo ss -tulpn \| grep :80`. |
| `variable is not set` al ejecutar Compose | No existe el `.env`. | `cp .env.example .env` |
| Los cambios del `.env`, `init.sql` o del volumen no se aplican | PostgreSQL inicializa solo con volumen vacío. | `docker compose down -v` (borra datos). |
| Cambié código y no se refleja | La imagen no se reconstruyó. | `docker compose up -d --build` |
| Un servicio no encuentra a otro por nombre | No comparten red, o se usó `localhost`. | Usa el nombre del servicio y revisa `networks`. |
| Contenedor en estado `Restarting` o `Exited` | Error al iniciar la aplicación. | `docker logs <contenedor>` |
| `502 Bad Gateway` justo después de `docker compose up` | Node aún está arrancando. | Espera unos 10 segundos y repite. |
| Jupyter no puede guardar notebooks | Permisos de `jupyter/notebooks`. | `sudo chown -R 1000:1000 jupyter/notebooks` |
| `ModuleNotFoundError: ... 'psycopg'` en el notebook | Driver equivocado en la URL. | Usa `postgresql+psycopg2://...` |
| El entorno va lento | El proyecto está en `/mnt/c/...`. | Muévelo al sistema de archivos de Linux (`~/proyectos`). |

**Método general de diagnóstico:**

1. `docker ps -a` (o `docker compose ps`): ¿el contenedor está corriendo o se detuvo?
2. `docker compose logs --tail 50 <servicio>`: ¿qué dice el error?
3. Verifica variables, puertos y nombres.
4. Solo después de leer el error, corrige y aplica: `docker compose up -d --build`. Cambiar la configuración a ciegas suele empeorar el problema.

---

## 10. Buenas prácticas

- **Secretos fuera del código y de Git.** Usa `.env` y mantenlo en `.gitignore`.
- **Fija versiones de las imágenes** (`postgres:16`, `node:20-alpine`) en vez de usar `latest`, para que el entorno sea reproducible. En este proyecto la imagen de Jupyter usa `latest`; conviene fijar una versión concreta.
- **Mínimo privilegio:** usuarios con solo los permisos que necesitan (como `lector`).
- **Publica solo los puertos necesarios.** La API no se publica porque nginx la expone; en un entorno real, tampoco se expondría el puerto 5432 al exterior.
- **Usa volúmenes** para todo dato que deba sobrevivir (bases de datos).
- **`healthcheck` + `depends_on`** para ordenar el arranque según el estado real de los servicios.
- **Imágenes livianas** (`alpine`) y `.dockerignore` para no copiar archivos innecesarios.
- **Un proceso por contenedor.**
- **Documenta mientras construyes**, y verifica cada paso antes de pasar al siguiente.
- **Cambia las contraseñas de ejemplo** antes de usar el entorno fuera del laboratorio, y evita en ellas espacios, comillas y los símbolos `# $ @ : /`.
- **Antes de `docker compose down -v`**, confirma que no hay datos que quieras conservar: borra los volúmenes.
- **Las credenciales no se escriben en el código ni en los notebooks**: se leen de variables de entorno.
- **No pongas contraseñas en `init.sql`.** El usuario `lector` del laboratorio tiene su contraseña escrita en el archivo, lo cual es aceptable para practicar pero no en producción.

---

## 11. Lista de verificación de entrega

- [ ] WSL2, Docker, Docker Compose y Git instalados y verificados.
- [ ] `docker compose up -d` levanta los servicios sin errores.
- [ ] `docker ps` muestra todos los contenedores en `Up`.
- [ ] Nginx muestra la página con los integrantes en http://localhost.
- [ ] La API responde en `/api/`, `/api/salud` y `/api/integrantes`.
- [ ] PostgreSQL tiene la base, los usuarios y el volumen de persistencia.
- [ ] pgAdmin se conecta al servidor y muestra la tabla `integrantes`.
- [ ] Jupyter ejecuta el notebook de consulta.
- [ ] La app de monitoreo responde en http://localhost/monitor/ y `/monitor/stats` devuelve JSON.
- [ ] `.env` **no** está en el repositorio.
- [ ] El `README.md` está completo.
- [ ] Las capturas están en `docs/capturas/`.
- [ ] Esta guía está en `docs/GUIA.md`.
- [ ] El enlace del repositorio se entrega en la plataforma.

## Integrantes 
```text
 id |          nombre          | codigo  |               rol
----+--------------------------+---------+----------------------------------
  1 | Andrés David Perea Ríos  | 2559770 | Base e infraestructura
  2 | Santiago Romero Restrepo | 2559949 | Servicios de datos y desarrollo
  3 | Jhon Kennedy Isaza Velez | 2559887 | App de monitoreo
```
## Parte 1: Base e infraestructura (Andrés)

Mi parte fue dejar listo todo lo básico para que mis compañeros pudieran montar sus servicios encima: instalar las herramientas, armar la estructura del proyecto, el `docker-compose.yml`, la red, el Nginx con la página de integrantes, PostgreSQL con su volumen y el repositorio en GitHub.

### 1. Instalación de las herramientas

Trabajé en Windows con WSL2 y Ubuntu.

Primero, en PowerShell como administrador:

```powershell
wsl --install -d Ubuntu
```

Reinicié el PC, abrí Ubuntu y creé mi usuario y contraseña.

Para que el comando `sudo systemctl start docker` que pide el PDF funcione en WSL, hay que activar systemd. Edité el archivo:

```bash
sudo nano /etc/wsl.conf
```

y le puse:

```
[boot]
systemd=true
```

Después en PowerShell `wsl --shutdown` y volví a abrir Ubuntu.

Luego instalé Docker Engine con el repositorio oficial de Docker (junto con el plugin de Compose) y Git:

```bash
sudo apt update && sudo apt install -y ca-certificates curl gnupg git
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Para no tener que escribir `sudo` cada vez que uso docker, me agregué al grupo (y cerré y abrí la terminal):

```bash
sudo usermod -aG docker $USER
sudo systemctl start docker
sudo systemctl enable docker
```

Para comprobar que todo quedó bien:

```bash
docker --version
docker compose version
git --version
docker run hello-world
```

Si el `hello-world` imprime el mensaje de bienvenida, Docker está funcionando.

### 2. Estructura del proyecto

```
entorno-docker/
├── docker-compose.yml
├── .env
├── .env.example
├── .gitignore
├── nginx/
│   ├── nginx.conf
│   └── html/index.html
├── postgres/
│   └── init.sql
├── api/          (Santiago)
├── jupyter/      (Santiago)
├── monitor/      (Jhon)
├── scripts/
│   └── verificar.sh
└── docs/
    └── capturas/
```

Cada servicio tiene su propia carpeta para que cada uno trabaje en lo suyo sin pisarse con los demás.

### 3. Variables de entorno (.env)

Las contraseñas y el nombre de la base de datos van en un archivo `.env`, para no dejarlas escritas dentro del compose. Ese archivo está en el `.gitignore` y no se sube a GitHub. Lo que sí se sube es `.env.example`, que es una copia sin las claves reales, para que quien clone el repo sepa qué variables tiene que crear:

```
POSTGRES_USER=admin
POSTGRES_PASSWORD=cambiar_esta_clave
POSTGRES_DB=entorno_db
```

Para usarlo: `cp .env.example .env` y cambiar la contraseña.

### 4. docker-compose.yml, red y volumen

Dejé el compose con dos servicios (nginx y postgres) y con los bloques de los demás comentados, para que mis compañeros los descomenten y los completen.

- **Red:** creé una red propia llamada `red_entorno` (tipo bridge). Todos los contenedores se conectan a ella y se encuentran entre sí por el nombre del servicio, por ejemplo la API le habla a la base de datos usando `postgres` como host, no una IP.
- **Volumen:** `pgdata`, montado en `/var/lib/postgresql/data`, para que los datos de PostgreSQL no se pierdan cuando se apaga el contenedor.
- **Puertos:** Nginx en el 80 y PostgreSQL en el 5432.
- **Healthcheck en Postgres:** para que los servicios que dependen de la base de datos (como la API) esperen a que esté lista.

### 5. Nginx y la página de integrantes

Nginx sirve el `index.html` que está en `nginx/html/`, con los datos del grupo. Además dejé en `nginx.conf` dos rutas ya configuradas como proxy: `/api/` apunta a la API de Santiago (`api:3000`) y `/monitor/` a la app de monitoreo de Jhon (`monitor:8000`). Así todo se puede abrir por el mismo puerto 80.

Para ver la página: abrir `http://localhost` en el navegador.

### 6. PostgreSQL

El contenedor crea la base de datos y el usuario principal a partir de las variables del `.env`. Además, el archivo `postgres/init.sql` se ejecuta automáticamente la primera vez que arranca y hace tres cosas: crea la tabla `integrantes`, la llena con los tres integrantes del grupo y crea un usuario `lector` que solo puede consultar (para practicar el tema de usuarios y permisos).

Para comprobar que quedó bien:

```bash
docker exec -it postgres psql -U admin -d entorno_db -c "SELECT * FROM integrantes;"
```

**Prueba de persistencia:** metí un registro de prueba, apagué todo con `docker compose down` (sin `-v`), lo volví a levantar y el registro seguía ahí:

```bash
docker exec -it postgres psql -U admin -d entorno_db -c "INSERT INTO integrantes (nombre, rol) VALUES ('Prueba', 'persistencia');"
docker compose down
docker compose up -d
docker exec -it postgres psql -U admin -d entorno_db -c "SELECT * FROM integrantes;"
```

Ojo: si se usa `docker compose down -v` el volumen se borra y se pierde todo. Eso sí sirve cuando se quiere que el `init.sql` se vuelva a ejecutar desde cero.

### 7. Repositorio en GitHub

```bash
git init
git add .
git commit -m "Estructura inicial del proyecto"
git branch -M main
git remote add origin https://github.com/andresdperea16-source/Sistemas-Operativos-Docker.git
git push -u origin main
```

Antes de hacer el commit revisé con `git status` que el `.env` no apareciera en la lista, para no subir contraseñas. Después agregué a mis compañeros como colaboradores desde Settings > Collaborators.

### 8. Comandos que más usé

| Comando | Para qué |
|---|---|
| `docker ps` | ver qué contenedores están corriendo |
| `docker logs nginx` | ver los registros de un contenedor |
| `docker exec -it postgres bash` | entrar al contenedor |
| `docker network ls` | ver las redes |
| `docker volume ls` | ver los volúmenes |
| `docker compose up -d` | levantar todo en segundo plano |
| `docker compose down` | apagar todo (conserva los volúmenes) |
| `docker compose restart nginx` | reiniciar un servicio |

También probé la conectividad entre contenedores desde Nginx hacia Postgres:

```bash
docker exec -it nginx ping -c 2 postgres
```

### 9. Errores comunes y cómo solucionarlos

Durante el despliegue y puesta en marcha del entorno en WSL2 (Ubuntu) con Docker y Docker Compose, se presentaron los siguientes inconvenientes y se resolvieron de la siguiente manera:

1. **`permission denied while trying to connect to the Docker daemon socket`**
   * **Causa:** El usuario de Ubuntu no formaba parte del grupo `docker`, por lo que no tenía permisos para comunicarse con el demonio.
   * **Solución:** Se agregó el usuario al grupo `docker` con `sudo usermod -aG docker $USER`, y posteriormente se cerró y volvió a abrir la terminal de WSL para aplicar el cambio de sesión.

2. **`Cannot connect to the Docker daemon` o `System has not been booted with systemd`**
   * **Causa:** El servicio de Docker no estaba en ejecución o WSL2 no había iniciado con `systemd` habilitado.
   * **Solución:** Se verificó que `/etc/wsl.conf` contuviera la línea `systemd=true`, se reinició WSL ejecutando `wsl --shutdown` desde PowerShell y se inició el servicio con `sudo systemctl start docker`.

3. **`port is already allocated` o `address already in use` en el puerto 80**
   * **Causa:** Otro servicio local en Windows (como IIS u otro servidor web) ya estaba ocupando el puerto `80`.
   * **Solución:** Se modificó el mapeo de puertos en `docker-compose.yml` a `"8080:80"` para acceder a la aplicación desde `http://localhost:8080`.

4. **El script `init.sql` no se ejecutó y la tabla `integrantes` no existía o conservaba datos anteriores**
   * **Causa:** PostgreSQL solo ejecuta los scripts de inicialización cuando el volumen de datos está vacío.
   * **Solución:** Se detuvieron los contenedores eliminando los volúmenes asociados mediante `docker compose down -v` (lo que elimina los datos previos) y se volvió a levantar la infraestructura con `docker compose up -d`.

5. **`bad interpreter` al ejecutar `verificar.sh`**
   * **Causa:** El archivo tenía saltos de línea en formato Windows (`CRLF` / `\r\n`), incompatibles con el intérprete de shell en Linux.
   * **Solución:** Se convirtieron los finales de línea a formato Unix (`LF`) mediante `sed -i 's/\r$//' scripts/verificar.sh`.

6. **`git status` mostraba el archivo `.env`**
   * **Causa:** El archivo de variables de entorno no estaba correctamente excluido o ya había sido rastreado previamente por Git.
   * **Solución:** Se verificó que `.env` estuviera listado en `.gitignore` y se retiró del seguimiento del repositorio sin eliminarlo del sistema de archivos mediante `git rm --cached .env`.

### 10. Capturas de mi parte

![Versiones, redes y volúmenes](docs/capturas/versiones-redes-volumenes.png.png)
![Página de Nginx](docs/capturas/nginx-integrantes.png.png)
![Persistencia de PostgreSQL](docs/capturas/postgres-persistencia.png.png)
![Repositorio en GitHub](docs/capturas/github-repo.png.png)

---

## Parte 2: Servicios de datos y desarrollo (Santiago)

Mi parte fue agregar al entorno la API en Node.js, pgAdmin 4 y Jupyter Lab. Los tres se conectan a PostgreSQL por la red `red_entorno`.

### 1. Servicios y accesos

| Servicio | Contenedor | Acceso |
|---|---|---|
| API Node.js (Express) | `api` | http://localhost/api/ |
| pgAdmin 4 | `pgadmin` | http://localhost:5050 |
| Jupyter Lab | `jupyter` | http://localhost:8888 |

La API no publica su puerto. Nginx recibe las peticiones que empiezan por `/api/` y las reenvía al contenedor `api` (puerto 3000).

### 2. Variables que agregué al .env

Además de las de PostgreSQL, el `.env` necesita estas tres. En `.env.example` están los valores de ejemplo:

```
PGADMIN_EMAIL=admin@entorno.com
PGADMIN_PASSWORD=sistemas_operativos2
JUPYTER_TOKEN=sistemas_operativos3
```

### 3. API Node.js

Está en la carpeta `api/` y tiene tres rutas:

| Ruta | Qué devuelve |
|---|---|
| `/api/` | Mensaje de bienvenida en JSON |
| `/api/salud` | Estado de la API y de la conexión con PostgreSQL |
| `/api/integrantes` | Los integrantes guardados en la base de datos |

Para probarla:

```bash
curl http://localhost/api/
curl http://localhost/api/salud
curl http://localhost/api/integrantes
```

Si justo después de levantar el entorno aparece un 502, es porque la API todavía está arrancando. Se esperan unos segundos y se repite.

![API integrantes](docs/capturas/api-integrantes.png)

### 4. pgAdmin 4

Se entra en http://localhost:5050 con `PGADMIN_EMAIL` y `PGADMIN_PASSWORD`. Para ver la base de datos hay que registrar el servidor:

1. Clic derecho en **Servers** y luego **Register → Server**.
2. En **General**, nombre: `postgres`.
3. En **Connection**: host `postgres`, puerto `5432`, y el usuario, la contraseña y la base de datos del `.env`.

El host es `postgres` y no `localhost` porque pgAdmin corre en otro contenedor.

Después se abre Databases → entorno_db → Schemas → public → Tables → integrantes → View/Edit Data.

![pgAdmin](docs/capturas/pgadmin-tabla.png)

### 5. Jupyter Lab

Se entra en http://localhost:8888 y se escribe el valor de `JUPYTER_TOKEN`. La carpeta `work` está conectada con `jupyter/notebooks/`, así que lo que se guarde ahí queda en el repositorio.

El notebook `consulta_integrantes.ipynb` se conecta a PostgreSQL con las variables de entorno del contenedor y muestra la tabla `integrantes`.

![Jupyter](docs/capturas/jupyter-notebook.png)

### 6. Si se cambian las contraseñas

PostgreSQL y pgAdmin solo leen su contraseña la primera vez que se crean sus volúmenes. Si se cambia el `.env` después, hay que empezar de cero (esto borra los datos guardados):

```bash
docker compose down -v
docker compose up -d --build
```

### 7. Errores que me pasaron

- **502 Bad Gateway en `/api/`:** la API todavía estaba arrancando. Esperé unos segundos y funcionó.
- **Las contraseñas nuevas no entraban:** había cambiado el `.env` con los volúmenes ya creados. Se solucionó con `docker compose down -v` y levantando de nuevo.
- **`No module named 'psycopg'` en Jupyter:** SQLAlchemy buscaba otro driver. Se arregló escribiendo `postgresql+psycopg2://` en la URL de conexión.

La explicación completa de cada servicio está en `docs/GUIA.md`, secciones 6.3, 6.4 y 6.5.


---

## Parte 3: Monitor de recursos y pruebas de estrés

### 1. El monitor (`monitor/`)

Es una app Flask + `psutil` que mide el sistema donde corre Docker (en WSL2, la máquina virtual de WSL2, no "todo Windows"). Se sirve con gunicorn (1 worker + 4 hilos, porque `psutil` guarda estado entre llamadas) y nginx la expone en **http://localhost/monitor/**. Con `pid: "host"` en el compose ve los procesos de todo el anfitrión, no solo los suyos; así el *Top procesos* muestra `node`, `postgres` o `python3` aunque vivan en otros contenedores.

| Ruta | Qué devuelve |
|---|---|
| `/monitor/` | Página con CPU total y por núcleo, load average, RAM, swap, disco, red y top 5 procesos (se actualiza sola) |
| `/monitor/stats` | El mismo estado en JSON (el dashboard de la app de estrés lo usa para CPU% y RAM%) |
| `/monitor/salud` | `{"estado": "ok"}` (también sirve para medir latencia) |

```bash
curl http://localhost/monitor/stats
```

### 2. Herramientas de monitoreo del SO (WSL)

```bash
bash scripts/setup_monitoreo.sh   # instala htop, sysstat (vmstat/iostat) y stress-ng
```

### 3. Notebook de entrenamiento (Actividad 2)

El contenedor `jupyter` ahora incluye PyTorch (CPU) y psutil. El notebook del profesor está en `jupyter/notebooks/training_ai_model.ipynb` (JupyterLab en http://localhost:8888, carpeta `work`). Se ajustó `IMG_RESIZE = 2500` para un equipo de 16 GB de RAM (guía: 1500 → 8 GB, 2000 → 12 GB, 2500+ → 16 GB), `BATCH_SIZE = 1` y `NUM_WORKERS` como parámetro para la optimización. Tras cambiar el Dockerfile: `docker compose up -d --build jupyter`.

### 4. Captura de evidencias y optimización

| Script | Para qué |
|---|---|
| `scripts/capture.sh <escenario> [segundos]` | Guarda en `evidencias/<escenario>/`: `vmstat_*.txt`, `iostat_*.txt`, `docker_stats_*.txt`, `top_*.txt`, `pg_*.txt` (conexiones y locks) y `latencia_*.csv` |
| `scripts/optimize.sh cpus\|mem\|renice\|reset` | `docker update --cpus/--memory`, `renice` de los `python3` del contenedor, o quitar límites |

El procedimiento completo (las 4 terminales, los escenarios reposo → web → notebook → simultáneo → optimización → recuperación) está en [`docs/PRUEBAS.md`](docs/PRUEBAS.md), y la plantilla de tablas del informe en [`docs/informe_resultados.md`](docs/informe_resultados.md).

> Los scripts `.sh` deben tener finales de línea LF (`sed -i 's/\r$//' scripts/*.sh` si dan `bad interpreter`).

### 5. Resultados

Mediciones completas en [`docs/informe_resultados.md`](docs/informe_resultados.md); datos crudos en `evidencias/<escenario>/`. Resumen (WSL2 con 12 GB y 12 hilos):

| Escenario | CPU total | load avg (pico) | Latencia media de la app |
|---|---|---|---|
| Reposo | 4 % | 0,9 | 4 ms |
| Web (4 mecanismos) | 33 % | 16,3 | 22 ms |
| Solo notebook | 11 % | 2,7 | 11 ms |
| Simultáneo | 93 % | 34,0 | 137 ms |
| Recuperación | 4 % | 3,3 | 7 ms |

Cambios al notebook del profesor: `IMG_RESIZE = 2500`, `NUM_WORKERS` como parámetro, `multiprocessing_context='fork'` (Python 3.14 usa `forkserver` y los workers no pueden importar las clases del notebook) y `AdaptiveAvgPool2d((16, 16))` en lugar de `(32, 32)`: con `(32, 32)` el modelo tiene 1.090 M de parámetros (~17 GB con gradientes y Adam), mientras que el enunciado habla de ~262 M; con `(16, 16)` son 285 M. En el compose, `jupyter` lleva `shm_size: "2gb"`.

## Parte 4: App Next.js de estrés, dashboard y despliegue (Persona B)

Mi parte fue convertir el motor de estrés de `stress-engine/` en una aplicación web **Next.js 14 (App Router + TypeScript)**, con un dashboard para controlar los cuatro mecanismos y ver métricas en vivo, y desplegarla como un servicio nuevo en el `docker-compose.yml` sin tocar los demás.

### 1. Qué es la app

Es el generador de carga del mini-proyecto. Desde el navegador se pueden iniciar y detener de forma individual el **HTTP Flood**, el **Query Flood**, el **Insert Flood** y el **Lock Contention**, configurando conexiones, duración y tamaño de lote. La descripción detallada de cada mecanismo está en la sección de mecanismos (Persona A).

```
Navegador ──► stress-app (Next.js :3000) ──┬─► postgres:5432   (motor de estrés, pg_stat_activity, pg_locks)
                                           ├─► monitor:8000    (/stats: CPU% y RAM% del sistema)
                                           └─► api:3000        (objetivo por defecto del HTTP Flood)
```

El navegador solo habla con Next.js. El servidor de Next.js consulta el monitor Flask por la red interna `red_entorno` (el monitor no publica puertos), así que no hay problemas de CORS.

**Dashboard (`http://localhost:3000`):**

| Elemento | Qué muestra o hace |
|---|---|
| Conexiones activas | `state = 'active'` en `pg_stat_activity`, junto con conexiones totales y `max_connections` |
| CPU % y RAM % | Los lee del `/stats` del monitor Flask; incluyen mini gráfica de los últimos 90 s y la carga promedio frente al número de núcleos |
| Sesiones bloqueadas y locks no concedidos | `wait_event_type = 'Lock'` y `pg_locks.granted = false` |
| Tarjeta por mecanismo | Formulario (conexiones, duración, lote, y URL o retención de lock según el caso), botones **Iniciar** y **Detener**, y métricas propias: operaciones, ops/s, latencia media, p95 y máxima, errores |
| Iniciar los 4 / Detener todo | Lanza o detiene los cuatro mecanismos a la vez (escenario de carga simultánea) |
| Descargar CSV | Exporta una muestra por segundo (CPU, RAM, conexiones, locks, ops/s y latencias por mecanismo) para las tablas del informe |
| Reiniciar datos | Detiene todo, vacía `stress_inserts` y reinicia los contadores de `stress_locks` |

### 2. Estructura

```
stress-engine/
├── Dockerfile                  (build multi-etapa, salida "standalone")
├── next.config.mjs
├── instrumentation.ts          (crea las tablas de prueba al arrancar la app)
├── app/
│   ├── page.tsx                (dashboard)
│   └── api/
│       ├── stress/estado       GET     estado de los mecanismos + foto de PostgreSQL
│       ├── stress/config       GET     valores por defecto y límites de los parámetros
│       ├── stress/[mecanismo]  POST    iniciar   |  DELETE  detener
│       ├── stress/todos        POST    iniciar los 4  |  DELETE  detener todo
│       ├── stress/reset        POST    reiniciar datos
│       ├── sistema             GET     CPU% y RAM% (proxy al /stats del monitor)
│       └── ping                GET     objetivo opcional del HTTP Flood sobre Next.js
├── lib/stress/                 (motor de estrés, Persona A)
└── scripts/run-stress.ts       (el mismo motor desde la terminal)
```

### 3. Instalación y ejecución

Requisitos: Docker y Docker Compose, y el archivo `.env` creado a partir de `.env.example` (`cp .env.example .env`).

```bash
git clone https://github.com/andresdperea16-source/Sistemas-Operativos-Docker.git
cd Sistemas-Operativos-Docker
cp .env.example .env
docker compose up -d --build
```

Para reconstruir solo la app después de un cambio:

```bash
docker compose up -d --build stress-app
docker logs -f stress-app
```

En el primer arranque la app crea las tablas de prueba (100 mil clientes, 1 millón de pedidos) y tarda unos segundos. En el log aparece `[stress] tablas listas: clientes=100000 pedidos=1000000 locks=10`. Cuando salga ese mensaje se puede abrir el dashboard en **http://localhost:3000**.

Variables opcionales en `.env`:

| Variable | Para qué | Por defecto |
|---|---|---|
| `STRESS_APP_PORT` | Puerto del dashboard en el anfitrión (usar 3001 si el 3000 está ocupado) | `3000` |
| `STRESS_MAX_CONEXIONES` | Tope de conexiones por mecanismo | `80` |
| `STRESS_ROWS_CLIENTES` / `STRESS_ROWS_PEDIDOS` | Tamaño de las tablas grandes | `100000` / `1000000` |

Verificación rápida:

```bash
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
curl http://localhost:3000/api/sistema        # CPU y RAM desde el monitor
curl http://localhost:3000/api/stress/estado  # conexiones activas y estado de los mecanismos
```

**Sin Docker (desarrollo):** `cd stress-engine && npm install && DB_HOST=localhost npm run dev`. El monitor no publica puertos, así que en ese modo CPU% y RAM% aparecen como "monitor no disponible" salvo que se defina `MONITOR_URL`.

### 4. Cambios en el compose

Antes de editarlo hice una copia: `docker-compose.yml.bak`. Solo se agregó el bloque `stress-app` (red `red_entorno`, `env_file: .env`, dependencia de `postgres` con healthcheck); los demás servicios quedaron igual. Para ver la diferencia:

```bash
diff docker-compose.yml.bak docker-compose.yml
```

### 5. Problemas que pueden aparecer

- **El dashboard dice "PostgreSQL no respondió":** durante un flood fuerte se pueden agotar las 100 conexiones de PostgreSQL. Es parte del experimento; se recupera al detener la carga.
- **CPU% y RAM% en "–":** el monitor no está arriba. Revisar con `docker logs monitor`.
- **`port is already allocated` en el 3000:** definir `STRESS_APP_PORT=3001` en `.env` y repetir `docker compose up -d`.
- **El HTTP Flood no genera carga visible:** probar con el objetivo `http://127.0.0.1:3000/api/ping`, que consume CPU en el propio Next.js, o aumentar las peticiones paralelas por conexión.

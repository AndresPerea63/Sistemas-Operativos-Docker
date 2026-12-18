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






## Parte 4: Motor de estrés y mecanismos (Santiago)

Mi parte fue construir el motor que genera la carga sobre el servidor: las tablas de prueba en PostgreSQL, los cuatro mecanismos de estrés (HTTP Flood, Query Flood, Insert Flood y Lock Contention), sus parámetros y las consultas de diagnóstico para observar qué pasa dentro de la base de datos mientras corre la carga.

El motor está escrito en TypeScript, no depende de Next.js y se puede ejecutar solo desde la terminal. La app de Next.js lo usa importando sus funciones.

### 1. Estructura del código

```text
stress-engine/
├── lib/stress/
│   ├── setup.ts         # crea las tablas y los datos de prueba (ensureSchema)
│   ├── mecanismos.ts    # los 4 mecanismos
│   ├── manager.ts       # iniciar, detener, detenerTodos, estado
│   ├── diagnostico.ts   # dbSnapshot: conexiones, bloqueos y WAL
│   ├── config.ts        # valores por defecto, límites y variables de entorno
│   ├── db.ts            # conexiones a PostgreSQL
│   ├── types.ts         # tipos compartidos
│   └── index.ts         # lo que se importa desde afuera
├── scripts/run-stress.ts  # ejecución desde la terminal
└── package.json
postgres/diagnostico.sql   # consultas de pg_stat_activity y pg_locks
```

### 2. Tablas de prueba

La app las crea al arrancar llamando a `ensureSchema()`, que usa `CREATE TABLE IF NOT EXISTS`. Solo llena una tabla si está vacía, así que se puede llamar en cada arranque sin duplicar datos.

| Tabla | Filas | Para qué sirve |
|---|---|---|
| `stress_clientes` | 100 000 | Tabla grande para los JOIN del Query Flood |
| `stress_pedidos` | 1 000 000 | Tabla grande para los JOIN del Query Flood |
| `stress_inserts` | empieza vacía | Destino del Insert Flood |
| `stress_locks` | 10 | Pocas filas "calientes" para el Lock Contention |

`stress_pedidos.cliente_id` no tiene índice a propósito: así el JOIN recorre toda la tabla y consume CPU, que es lo que se quiere medir.

### 3. Los cuatro mecanismos

Todas las conexiones de la base de datos se identifican con `application_name = stress-<mecanismo>`, así se distinguen en `pg_stat_activity`.

**HTTP Flood.** Cada conexión lanza peticiones GET a una URL, por defecto la API (`http://api:3000/integrantes`), que a su vez consulta PostgreSQL. Estresa la red y la CPU de la API. No abre conexiones propias a la base.

**Query Flood.** Cada conexión ejecuta sin parar un JOIN entre `stress_clientes` y `stress_pedidos`, con agregación (`count`, `sum`, `avg`) y ordenamiento. Estresa la CPU y la memoria de PostgreSQL. PostgreSQL puede lanzar procesos paralelos para cada consulta.

**Insert Flood.** Cada conexión inserta filas en `stress_inserts` por lotes, cada INSERT en su propia transacción. Estresa el disco, porque cada commit escribe en el WAL (registro de transacciones de PostgreSQL).

**Lock Contention.** Todas las conexiones piden `SELECT ... FOR UPDATE` sobre las mismas filas de `stress_locks`, mantienen el lock un tiempo y luego hacen `UPDATE` y `COMMIT`. Solo una transacción puede tener el lock a la vez y las demás esperan. No consume mucha CPU ni disco: el efecto se ve en la latencia y en las conexiones bloqueadas. Las filas se piden siempre en el mismo orden, así que no hay deadlocks.

### 4. Parámetros

Todos los mecanismos reciben `conexiones`, `duracion` y `lote`. Si no se pasa alguno se usa el valor por defecto, y si el valor se sale del rango, el motor lo ajusta al límite.

| Parámetro | Qué es | Límites |
|---|---|---|
| `conexiones` | Conexiones concurrentes | 1 a 80 |
| `duracion` | Segundos de carga; se detiene sola al terminar | 1 a 600 |
| `lote` | Depende del mecanismo (ver tabla de abajo) | 1 a 10 000 |

| Mecanismo | `lote` significa | Parámetro extra | Defecto (conexiones / duración / lote) |
|---|---|---|---|
| `http-flood` | Peticiones paralelas por conexión en cada ciclo | `url` | 20 / 30 / 1 |
| `query-flood` | No se usa | Ninguno | 10 / 30 / 1 |
| `insert-flood` | Filas por cada INSERT | Ninguno | 10 / 30 / 500 |
| `lock-contention` | Filas bloqueadas por transacción (máximo 10) | `retencionMs`: milisegundos que se retiene el lock (0 a 30 000) | 10 / 30 / 1, retención 500 |

El tope de 80 conexiones deja margen frente a `max_connections` de PostgreSQL (100 por defecto), para que pgAdmin, la API y las consultas de diagnóstico no se queden sin conexión.

### 5. Variables de entorno

| Variable | Por defecto | Uso |
|---|---|---|
| `DB_HOST` | `localhost` | Dentro de docker compose debe ser `postgres` |
| `DB_PORT` | `5432` | Puerto de PostgreSQL |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Los de `.env.example` | Credenciales |
| `STRESS_HTTP_TARGET` | `http://api:3000/integrantes` | Destino del HTTP Flood |
| `STRESS_MAX_CONEXIONES` | `80` | Tope de conexiones |
| `STRESS_ROWS_CLIENTES` / `_PEDIDOS` / `_LOCKS` | 100 000 / 1 000 000 / 10 | Tamaño de las tablas |

`STRESS_ROWS_*` solo se aplica la primera vez que se crean las tablas. Para cambiar el tamaño después hay que borrar las tablas `stress_clientes` y `stress_pedidos` y volver a ejecutar `setup`.

### 6. Cómo ejecutarlo

Con los contenedores levantados (`docker compose up -d`), desde la carpeta `stress-engine`:

```bash
npm install
set -a; source ../.env; set +a   # carga las credenciales del .env
npx tsx scripts/run-stress.ts setup
```

El script no lee el `.env` por su cuenta. Si cambiaron las contraseñas respecto a `.env.example`, el `source` es necesario. Como el puerto 5432 está publicado, desde WSL el host `localhost` funciona.

Cada mecanismo por separado:

```bash
npx tsx scripts/run-stress.ts query-flood --conexiones 20 --duracion 30
npx tsx scripts/run-stress.ts insert-flood --conexiones 10 --lote 1000 --duracion 20
npx tsx scripts/run-stress.ts lock-contention --conexiones 15 --lote 2 --retencion 800
npx tsx scripts/run-stress.ts http-flood --url http://localhost:3000/integrantes --conexiones 30
```

Los cuatro a la vez (prueba simultánea):

```bash
npx tsx scripts/run-stress.ts todos --duracion 30
```

Con `todos`, los parámetros se aplican a los cuatro por igual. Para vaciar `stress_inserts` y reiniciar los contadores entre pruebas:

```bash
npx tsx scripts/run-stress.ts reset
```

Mientras corre, la terminal muestra una tabla con las operaciones, las operaciones por segundo, la latencia media y p95, y los errores de cada mecanismo, además de las conexiones activas de PostgreSQL. Con `Ctrl+C` se detiene todo.

Desde código (así lo usa la app de Next.js):

```ts
import { ensureSchema, iniciar, detener, estado, dbSnapshot } from "@/lib/stress";

await ensureSchema();
await iniciar("insert-flood", { conexiones: 10, duracion: 30, lote: 500 });
estado();           // métricas de cada mecanismo
await dbSnapshot(); // conexiones activas, bloqueos y WAL
await detener("insert-flood");
```

### 7. Consultas de diagnóstico

Se ejecutan en otra terminal mientras corre la carga:

```bash
docker exec -i postgres psql -U admin -d entorno_db < postgres/diagnostico.sql
```

Qué muestra cada consulta de `postgres/diagnostico.sql`:

| Consulta | Qué muestra |
|---|---|
| Conexiones por estado | Cuántas conexiones hay `active`, `idle`, etc. |
| Conexiones `stress-%` | Cuántas abrió cada mecanismo |
| Consultas no inactivas | Qué se está ejecutando y desde hace cuánto |
| Sesiones esperando un lock | Quién espera (`wait_event_type = 'Lock'`) y quién lo bloquea (`pg_blocking_pids`) |
| `pg_locks` no concedidos | Locks pedidos que todavía no se otorgan |
| Transacciones que bloquean | Quién tiene el lock y desde hace cuánto |
| `pg_stat_wal` | Registros y bytes escritos en el WAL |
| Tablas `stress_%` | Filas y tamaño de cada tabla de prueba |

Qué se espera ver con cada mecanismo:

- **Query Flood:** conexiones `active` y consultas largas en la tercera consulta.
- **Insert Flood:** `wal_bytes` creciendo rápido y `stress_inserts` aumentando de tamaño.
- **Lock Contention:** una sesión que tiene el lock y las demás con `wait_event_type = 'Lock'`, y filas con `granted = false` en `pg_locks`.
- **HTTP Flood:** casi nada dentro de PostgreSQL; el efecto se ve en el consumo de la API y en la red.

### 8. Cosas a tener en cuenta

- **Los procesos paralelos de PostgreSQL** heredan el `application_name` de la conexión que los lanza. Por eso las consultas de diagnóstico filtran `backend_type = 'client backend'`; si no, el Query Flood parece tener más conexiones de las que abrió.
- **El generador de carga corre en la misma máquina que el servidor.** Parte de la CPU y la RAM que se miden es del propio generador, no solo del sistema bajo prueba.
- **El Query Flood es pesado.** Con 1 millón de filas, cada JOIN puede tardar varios segundos. Si el equipo se queda muy lento, hay que bajar `STRESS_ROWS_PEDIDOS` antes de crear las tablas, o usar menos conexiones.
- **Una ejecución por mecanismo a la vez.** Si se intenta iniciar un mecanismo que ya está corriendo, el motor responde con un error.
- **Al detener un mecanismo** se cierran sus conexiones en PostgreSQL; no deben quedar sesiones `stress-%` abiertas.





# Procedimiento de pruebas y evidencias (Persona C)

Equipo de pruebas: AMD Ryzen 7 7445HS, 6 núcleos / 12 hilos, 15,2 GB de RAM → `IMG_RESIZE = 2500` en el notebook (guía del profesor: 1500 = 8 GB, 2000 = 12 GB, 2500+ = 16 GB), `BATCH_SIZE = 1`.

## 0. Preparación (una sola vez, en WSL)

```bash
bash scripts/setup_monitoreo.sh        # instala htop, sysstat, stress-ng y hace vmstat 1 5
docker compose up -d --build           # reconstruye jupyter con PyTorch + psutil
cp docker-compose.yml docker-compose.yml.bak   # copia de seguridad antes de tocar el compose
```

Antes de la sesión: cerrar programas pesados de Windows y comprobar `free -h` (≥ 8 GB libres para la Actividad 2). Si WSL2 limita la RAM, subir el límite en `%UserProfile%\.wslconfig` (`memory=12GB`, `processors=12`) y ejecutar `wsl --shutdown`.

## 1. Las 4 terminales

| Terminal | Comando |
|---|---|
| 1 | `htop -d 5` (F5 = árbol, F4 = filtrar `docker`) |
| 2 | `watch -n1 'docker stats --no-stream'` |
| 3 | `bash scripts/capture.sh <escenario> <segundos>` (graba vmstat, iostat, docker stats, top, pg_stat_activity y latencia en `evidencias/<escenario>/`) |
| 4 | `docker exec -it postgres psql -U admin -d entorno_db -f /dev/stdin < postgres/diagnostico.sql` (o pgAdmin) para `pg_stat_activity` / `pg_locks` |

## 2. Escenarios (cada uno con captura de pantalla etiquetada)

| # | Escenario | Qué hacer | Comando de captura |
|---|---|---|---|
| 1 | Reposo (baseline) | Nada activo | `bash scripts/capture.sh reposo 120` |
| 2 | Solo web | Dashboard: HTTP Flood, luego Query, Insert y Lock Contention **por separado** (anotar el momento de cada uno) | `bash scripts/capture.sh web 300` |
| 3 | Solo notebook | JupyterLab :8888, ejecutar celdas en orden, sin pausa entre la 3 y la 4 | `bash scripts/capture.sh notebook 300` |
| 4 | Simultáneo | HTTP Flood + Query Flood **y** notebook a la vez, ≥ 5 min | `bash scripts/capture.sh simultaneo 300` |
| 5 | Optimización | Aplicar una medida y repetir el escenario 4 | `bash scripts/optimize.sh cpus 1.0` y luego `bash scripts/capture.sh simultaneo_opt 300` |
| 6 | Recuperación | Detener la app desde el dashboard, interrumpir el kernel (■), esperar 2 min | `bash scripts/capture.sh recuperacion 120` |

Cuidado: nunca cerrar JupyterLab sin interrumpir antes el kernel. Para volver a la configuración original: `bash scripts/optimize.sh reset`.

## 3. Optimizaciones a medir (capítulo 7)

- `bash scripts/optimize.sh cpus 1.0` → `docker update --cpus 1.0 jupyter`
- `bash scripts/optimize.sh renice 10` → `renice -n 10` sobre los `python3` del contenedor
- `NUM_WORKERS = 0` o `1` en la celda 2 del notebook (reiniciar el kernel)
- Si hay OOM: bajar `IMG_RESIZE` o `bash scripts/optimize.sh mem 3g`

Para cada una, anotar: CPU% de `node`, `postgres` y `python3`, RAM%, load average, latencia media/p95 y segundos por batch del entrenamiento, antes y después.

## 4. Mapa de evidencias (E5)

Cada captura de htop / vmstat / iostat / docker stats se nombra `escenario_herramienta.png` (por ejemplo `simultaneo_htop.png`) y se explica en el PDF con: qué se hizo → proceso afectado → recurso saturado → métrica → decisión. Los `.txt`/`.csv` de `evidencias/` se entregan junto al PDF.

## 5. Tablas para el informe

Ver `docs/informe_resultados.md` (plantilla con las tablas de CPU%, RAM%, conexiones y latencia para llenar con los datos medidos).

#!/usr/bin/env bash
# Ejecuta un escenario completo (carga + captura de evidencias). Correr en WSL desde la raíz del repo:
#   bash scripts/escenario.sh <web|notebook|simultaneo|simultaneo_opt|recuperacion>
# Usa la API de la app de estrés (puerto 3000) y el notebook training_ai_model.ipynb del contenedor jupyter.
set -u
cd "$(dirname "$0")/.."
ESC="${1:?uso: escenario.sh <web|notebook|simultaneo|simultaneo_opt|recuperacion>}"
API="http://localhost:3000/api/stress"
export APP_URL="${APP_URL:-http://localhost:3000/api/ping}"   # latencia de la app Next.js
DIR="evidencias/$ESC"; rm -rf "$DIR"; mkdir -p "$DIR"
ev() { echo "$(date +%T) $*" | tee -a "$DIR/eventos.txt"; }
iniciar() { ev "INICIO $1 $2"; curl -s -m 10 -X POST -H 'Content-Type: application/json' -d "$2" "$API/$1" > /dev/null; }
detener_todo() { curl -s -m 20 -X DELETE "$API/todos" > /dev/null; }

# El notebook se ejecuta como script (ipython) para registrar la hora de cada batch.
notebook() {  # $1 = segundos máximos
  docker exec jupyter bash -c "cd /home/jovyan/work && jupyter nbconvert --to python training_ai_model.ipynb --output-dir /tmp --output train >/dev/null 2>&1; \
    PYTHONUNBUFFERED=1 MPLBACKEND=Agg timeout $1 ipython -c 'exec(open(\"/tmp/train.py\").read())' 2>&1" \
    | tr '\r' '\n' | while IFS= read -r l; do echo "$(date +%T) $l"; done > "$DIR/notebook_log.txt" &
}

case "$ESC" in
  web)
    ( sleep 10;  iniciar http-flood      '{"conexiones":50,"duracion":50}'
      sleep 60;  iniciar query-flood     '{"conexiones":20,"duracion":50}'
      sleep 60;  iniciar insert-flood    '{"conexiones":20,"duracion":50,"lote":1000}'
      sleep 60;  iniciar lock-contention '{"conexiones":20,"duracion":50,"retencionMs":1000}' ) &
    bash scripts/capture.sh web 270 >/dev/null; wait ;;
  notebook)
    ( sleep 10; ev "INICIO notebook"; notebook 270; wait ) &
    bash scripts/capture.sh notebook 300 >/dev/null; wait ;;
  simultaneo|simultaneo_opt|simultaneo_opt_pg)
    # simultaneo_opt: limita jupyter a 1 CPU; simultaneo_opt_pg: limita postgres a 4 CPUs
    [ "$ESC" = simultaneo_opt ] && bash scripts/optimize.sh cpus "${CPUS:-1.0}" | tee -a "$DIR/eventos.txt"
    [ "$ESC" = simultaneo_opt_pg ] && JUPYTER_CONTAINER=postgres bash scripts/optimize.sh cpus "${CPUS:-4}" | tee -a "$DIR/eventos.txt"
    ( sleep 5;  iniciar http-flood  '{"conexiones":50,"duracion":280}'
      iniciar query-flood '{"conexiones":20,"duracion":280}'
      sleep 10; ev "INICIO notebook"; notebook 270; wait ) &
    bash scripts/capture.sh "$ESC" 300 >/dev/null; wait
    [ "$ESC" = simultaneo_opt ] && bash scripts/optimize.sh reset
    [ "$ESC" = simultaneo_opt_pg ] && JUPYTER_CONTAINER=postgres bash scripts/optimize.sh reset ;;
  recuperacion)
    detener_todo; docker exec jupyter pkill -f ipython >/dev/null 2>&1; ev "App detenida y notebook interrumpido"
    bash scripts/capture.sh recuperacion 120 >/dev/null ;;
  *) echo "escenario desconocido"; exit 1 ;;
esac
detener_todo
ev "FIN $ESC"

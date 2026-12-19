#!/usr/bin/env bash
# Captura de evidencias de un escenario (corre en WSL, desde la raíz del repo).
#   bash scripts/capture.sh <escenario> [segundos]      ej: bash scripts/capture.sh simultaneo 300
# Escenarios: reposo | web | notebook | simultaneo | simultaneo_opt | recuperacion
# Genera evidencias/<escenario>/: vmstat, iostat, docker stats, top, pg_stat_activity, latencia.
# Variables opcionales: PG_CONTAINER, APP_URL (poner la URL del dashboard Next.js cuando esté desplegado).
set -u
[ -f .env ] && { set -a; . ./.env; set +a; }
PG_CONTAINER="${PG_CONTAINER:-postgres}"
APP_URL="${APP_URL:-http://localhost/monitor/salud}"
ESC="${1:?uso: capture.sh <escenario> [segundos]}"
SEG="${2:-120}"
N=$((SEG / 2))
DIR="evidencias/$ESC"
mkdir -p "$DIR"
echo "[$(date +%T)] Inicio '$ESC' (${SEG}s)" | tee "$DIR/timestamps.txt"

vmstat 2 "$N"     > "$DIR/vmstat_${ESC}.txt" &
iostat -xz 2 "$N" > "$DIR/iostat_${ESC}.txt" &

( for _ in $(seq 1 "$N"); do
    echo "== $(date +%T)"
    docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}\t{{.NetIO}}\t{{.BlockIO}}'
  done ) > "$DIR/docker_stats_${ESC}.txt" &

( for _ in $(seq 1 "$N"); do
    echo "== $(date +%T)"; top -b -n 1 -o %CPU | head -15
    sleep 2
  done ) > "$DIR/top_${ESC}.txt" &

# Latencia (segundos por petición) cada 2 s
( echo "hora,http_code,tiempo_s"
  for _ in $(seq 1 "$N"); do
    curl -s -o /dev/null -m 10 -w "$(date +%T),%{http_code},%{time_total}\n" "$APP_URL" || echo "$(date +%T),ERR,10"
    sleep 2
  done ) > "$DIR/latencia_${ESC}.csv" &

# Estado de PostgreSQL cada 5 s
( for _ in $(seq 1 $((SEG / 5))); do
    echo "== $(date +%T)"
    docker exec "$PG_CONTAINER" psql -U "${POSTGRES_USER:-admin}" -d "${POSTGRES_DB:-entorno_db}" \
      -c "SELECT state, count(*) FROM pg_stat_activity GROUP BY state;" \
      -c "SELECT count(*) AS locks_esperando FROM pg_locks WHERE NOT granted;"
    sleep 5
  done ) > "$DIR/pg_${ESC}.txt" 2>&1 &

wait
cat /proc/loadavg > "$DIR/loadavg_final.txt"; free -h > "$DIR/free_final.txt"
curl -s http://localhost/monitor/stats > "$DIR/monitor_stats_final.json"
echo "[$(date +%T)] Fin '$ESC'. Archivos en $DIR" | tee -a "$DIR/timestamps.txt"

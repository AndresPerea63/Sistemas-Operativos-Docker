#!/usr/bin/env bash
# Optimizaciones del capítulo 7 del enunciado (corre en WSL).
#   bash scripts/optimize.sh cpus   [1.0]   -> limita las CPUs del contenedor jupyter
#   bash scripts/optimize.sh mem    [3g]    -> limita su RAM (si el modelo no cabe, el kernel lo mata: OOM)
#   bash scripts/optimize.sh renice [10]    -> sube el 'nice' de los python3 del contenedor (usa sudo)
#   bash scripts/optimize.sh reset          -> quita límites
# Medir ANTES y DESPUÉS con scripts/capture.sh (simultaneo vs simultaneo_opt).
set -e
C="${JUPYTER_CONTAINER:-jupyter}"
ACCION="${1:?cpus | mem | renice | reset}"; V="${2:-}"
case "$ACCION" in
  cpus)   docker update --cpus "${V:-1.0}" "$C" ;;
  mem)    docker update --memory "${V:-3g}" --memory-swap "${V:-3g}" "$C" ;;
  # --cpus 0 NO quita el límite en Docker; se deja el total de núcleos, que equivale a sin límite
  reset)  docker update --cpus "$(nproc)" --memory 0 --memory-swap -1 "$C" ;;
  renice)
    for pid in $(docker top "$C" -eo pid,comm | awk '$2 ~ /python/ {print $1}'); do
      sudo renice -n "${V:-10}" -p "$pid"
    done ;;
  *) echo "acción desconocida"; exit 1 ;;
esac
docker inspect -f 'NanoCpus={{.HostConfig.NanoCpus}} Memory={{.HostConfig.Memory}}' "$C"

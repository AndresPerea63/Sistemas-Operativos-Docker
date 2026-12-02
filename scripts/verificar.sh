#!/usr/bin/env bash
# Verifica herramientas y estado del entorno. Uso: bash scripts/verificar.sh
echo "== Versiones =="
docker --version
docker compose version
git --version
echo; echo "== Contenedores =="
docker ps
echo; echo "== Redes =="
docker network ls
echo; echo "== Volúmenes =="
docker volume ls
echo; echo "== Nginx responde =="
curl -sI http://localhost | head -n 1
echo; echo "== Postgres listo =="
docker exec postgres pg_isready

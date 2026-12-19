#!/usr/bin/env bash
# Instala las herramientas de monitoreo en WSL (Ubuntu) y hace la prueba previa del enunciado (9.1).
set -e
sudo apt-get update
sudo apt-get install -y htop sysstat procps curl stress-ng
vmstat 1 5
iostat -xz 1 2
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
free -h && nproc && df -h /

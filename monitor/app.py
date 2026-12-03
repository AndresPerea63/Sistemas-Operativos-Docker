"""App de monitoreo de recursos: Flask + psutil.

Expone:
  GET /        -> página (static/index.html)
  GET /stats   -> JSON con CPU, RAM, disco, red y procesos
  GET /salud   -> {"estado": "ok"}

Nota: dentro de un contenedor, psutil mide la máquina virtual de WSL2 / el
anfitrión Linux, no "el Windows completo".
"""
import platform
import socket
import time

import psutil
from flask import Flask, jsonify, send_from_directory

app = Flask(__name__, static_folder="static", static_url_path="/static")

# La primera lectura de cpu_percent siempre devuelve 0.0; se "calienta" al iniciar.
psutil.cpu_percent(interval=None, percpu=True)
for _p in psutil.process_iter(["cpu_percent"]):
    pass

_net_prev = {"t": time.time(), "io": psutil.net_io_counters()}


def _velocidad_red():
    """Bytes por segundo de subida y bajada desde la última consulta."""
    ahora = time.time()
    io = psutil.net_io_counters()
    dt = max(ahora - _net_prev["t"], 0.001)
    subida = (io.bytes_sent - _net_prev["io"].bytes_sent) / dt
    bajada = (io.bytes_recv - _net_prev["io"].bytes_recv) / dt
    _net_prev["t"], _net_prev["io"] = ahora, io
    return max(subida, 0), max(bajada, 0)


def _top_procesos(n=5):
    procs = []
    for p in psutil.process_iter(["pid", "name", "cpu_percent", "memory_percent"]):
        try:
            procs.append(p.info)
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    procs.sort(key=lambda x: (x["cpu_percent"] or 0, x["memory_percent"] or 0), reverse=True)
    return [
        {
            "pid": p["pid"],
            "nombre": p["name"],
            "cpu": round(p["cpu_percent"] or 0, 1),
            "ram": round(p["memory_percent"] or 0, 1),
        }
        for p in procs[:n]
    ]


@app.get("/")
def inicio():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/salud")
def salud():
    return jsonify(estado="ok")


@app.get("/stats")
def stats():
    mem = psutil.virtual_memory()
    swap = psutil.swap_memory()
    disco = psutil.disk_usage("/")
    subida, bajada = _velocidad_red()
    por_nucleo = psutil.cpu_percent(interval=None, percpu=True)
    try:
        carga = [round(x, 2) for x in psutil.getloadavg()]
    except OSError:
        carga = [0, 0, 0]

    return jsonify(
        sistema={
            "host": socket.gethostname(),
            "so": f"{platform.system()} {platform.release()}",
            "nucleos": psutil.cpu_count(logical=True),
            "uptime_s": int(time.time() - psutil.boot_time()),
        },
        cpu={
            "total": round(sum(por_nucleo) / len(por_nucleo), 1),
            "por_nucleo": por_nucleo,
            "carga": carga,
        },
        ram={"total": mem.total, "usada": mem.used, "porcentaje": mem.percent},
        swap={"total": swap.total, "usada": swap.used, "porcentaje": swap.percent},
        disco={"total": disco.total, "usado": disco.used, "porcentaje": disco.percent},
        red={"subida_bps": round(subida), "bajada_bps": round(bajada)},
        procesos=_top_procesos(),
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)

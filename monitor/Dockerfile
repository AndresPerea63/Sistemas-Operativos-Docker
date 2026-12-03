FROM python:3.12-slim

# Evita archivos .pyc y fuerza salida sin búfer (logs en tiempo real)
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Usuario sin privilegios (buena práctica de seguridad), creado antes de copiar el código
RUN useradd --create-home appuser

# Primero las dependencias: así Docker reutiliza esta capa si solo cambia el código
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# --chown deja los archivos a nombre de appuser, sin importar los permisos que tengan en tu equipo
COPY --chown=appuser:appuser . .

USER appuser

EXPOSE 8000

# 1 worker + 4 hilos: psutil guarda estado entre llamadas (CPU, red)
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--workers", "1", "--threads", "4", "app:app"]

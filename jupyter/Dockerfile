FROM quay.io/jupyter/base-notebook:latest
# PyTorch (solo CPU, sin CUDA) y psutil para el notebook de entrenamiento (training_ai_model.ipynb)
RUN pip install --no-cache-dir torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cpu
RUN pip install --no-cache-dir pandas sqlalchemy psycopg2-binary matplotlib psutil

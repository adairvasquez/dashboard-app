FROM python:3.11-slim

WORKDIR /app

# Instalamos dependencias primero (mejor cacheo de capas)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiamos el código
COPY . .

# Carpeta donde vivirá el archivo SQLite (se monta como volumen en compose)
RUN mkdir -p /data

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]

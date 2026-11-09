FROM python:3.11-slim

WORKDIR /app

# Instalamos dependencias primero (mejor cacheo de capas)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copiamos el código
COPY . .

# Usuario sin privilegios (no ejecutamos la app como root).
# /data es donde vivirá el SQLite (volumen): debe pertenecer a ese usuario.
RUN useradd --system --no-create-home app \
    && mkdir -p /data && chown app /data
USER app

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]

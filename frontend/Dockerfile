FROM python:3.11-slim

WORKDIR /app

# Archivos estáticos del frontend
COPY login.html .
COPY dashboard.html .
COPY css ./css
COPY js ./js

# Servidor/proxy en Python puro
COPY app_server.py .

EXPOSE 80

CMD ["python", "app_server.py"]

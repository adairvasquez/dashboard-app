FROM python:3.11-slim

WORKDIR /app

# Archivos estáticos del frontend
COPY login.html .
COPY dashboard.html .
COPY cambiar-password.html .
COPY css ./css
COPY js ./js

# Servidor/proxy en Python puro
COPY app_server.py .

# Puerto > 1024 para poder correr sin root.
ENV PORT=8080
EXPOSE 8080
USER nobody

CMD ["python", "app_server.py"]

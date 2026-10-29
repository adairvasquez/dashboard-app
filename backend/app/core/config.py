"""Configuración central de la aplicación.

Lee variables de entorno (con valores por defecto) usando pydantic-settings.
Así podemos inyectar la configuración desde docker-compose sin tocar el código.
"""
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Clave para firmar los JWT. En producción DEBE venir por variable de entorno.
    SECRET_KEY: str = "cambia-esta-clave-en-produccion"
    ALGORITHM: str = "HS256"
    # Tiempo de vida del token de acceso (en minutos).
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Ruta del archivo SQLite. Se guarda en /data (volumen persistente en Docker).
    DATABASE_URL: str = "sqlite:////data/app.db"

    # Usuario administrador que se crea automáticamente al arrancar (seed).
    FIRST_ADMIN_EMAIL: str = "admin@local.com"
    FIRST_ADMIN_PASSWORD: str = "admin123"

    # Origen permitido para CORS (el frontend).
    FRONTEND_ORIGIN: str = "http://localhost:8080"

    class Config:
        env_file = ".env"


settings = Settings()

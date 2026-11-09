"""Configuración central de la aplicación.

Lee variables de entorno usando pydantic-settings. Los secretos (SECRET_KEY y
la contraseña del admin inicial) NO tienen valor por defecto: si faltan, la
app no arranca (falla rápido en vez de correr con una clave débil).
"""
from pydantic import field_validator
from pydantic_settings import BaseSettings

# Valores de ejemplo que históricamente estuvieron en el repo: están "quemados".
_VALORES_PROHIBIDOS = {
    "super-secreto-cambialo",
    "cambia-esta-clave-en-produccion",
    "admin123",
}


class Settings(BaseSettings):
    # Clave para firmar/derivar secretos de la app. Obligatoria, >= 32 caracteres.
    SECRET_KEY: str

    # Ruta del archivo SQLite. Se guarda en /data (volumen persistente en Docker).
    DATABASE_URL: str = "sqlite:////data/app.db"

    # Usuario administrador que se crea automáticamente al arrancar (seed).
    FIRST_ADMIN_EMAIL: str = "admin@local.com"
    FIRST_ADMIN_PASSWORD: str

    # Origen permitido para CORS (el frontend).
    FRONTEND_ORIGIN: str = "http://localhost:8080"

    # ----- Sesiones (cookie) -----
    SESSION_COOKIE_NAME: str = "session"
    # Se cierra la sesión tras este tiempo SIN actividad (se renueva en cada uso).
    SESSION_IDLE_MINUTES: int = 120
    # Tope absoluto de una sesión aunque haya actividad (un turno largo).
    SESSION_ABSOLUTE_HOURS: int = 12
    # Cookie "Secure": solo viaja por HTTPS. Poner false SOLO en desarrollo local.
    COOKIE_SECURE: bool = True

    # ----- Rate limiting del login -----
    LOGIN_MAX_FAILS_PER_EMAIL: int = 5
    LOGIN_MAX_FAILS_PER_IP: int = 20
    LOGIN_WINDOW_MINUTES: int = 15

    @field_validator("SECRET_KEY")
    @classmethod
    def _validar_secret(cls, v: str) -> str:
        if v in _VALORES_PROHIBIDOS or len(v) < 32:
            raise ValueError("SECRET_KEY debe ser aleatoria y tener al menos 32 caracteres")
        return v

    @field_validator("FIRST_ADMIN_PASSWORD")
    @classmethod
    def _validar_pass_admin(cls, v: str) -> str:
        if v in _VALORES_PROHIBIDOS or len(v) < 10:
            raise ValueError("FIRST_ADMIN_PASSWORD debe tener al menos 10 caracteres y no ser un valor de ejemplo")
        return v

    class Config:
        env_file = ".env"


settings = Settings()

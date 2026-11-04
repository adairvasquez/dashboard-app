"""Utilidades de seguridad: hashing de contraseñas y manejo de JWT."""
import secrets
from datetime import datetime, timedelta

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings

# Contexto de hashing. bcrypt es el estándar para contraseñas.
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(subject: str) -> str:
    """Crea un JWT cuyo 'sub' es el email del usuario."""
    expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": subject, "exp": expire}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> str | None:
    """Devuelve el 'sub' (email) si el token es válido, o None si no lo es."""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return payload.get("sub")
    except JWTError:
        return None


def generar_reset_token() -> str:
    """Genera un token aleatorio seguro para recuperar la contraseña."""
    return secrets.token_urlsafe(32)


def expiracion_reset_token() -> datetime:
    """Devuelve el instante en que expira un token de recuperación (ahora + 10 min)."""
    return datetime.utcnow() + timedelta(minutes=10)

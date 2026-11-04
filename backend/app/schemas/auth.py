"""Schemas relacionados con autenticación y tokens."""
from pydantic import BaseModel, EmailStr, Field


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    email: str
    password: str


class SolicitudReset(BaseModel):
    """Entrada para pedir recuperación: solo el email del usuario."""
    email: EmailStr


class ConfirmarReset(BaseModel):
    """Entrada para confirmar el cambio: el token recibido + la nueva contraseña."""
    token: str
    nueva_password: str = Field(min_length=6)

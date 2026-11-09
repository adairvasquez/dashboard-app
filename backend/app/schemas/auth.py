"""Schemas relacionados con autenticación."""
from pydantic import BaseModel, Field, model_validator

from app.core.security import validar_password


class LoginRequest(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class CambiarPassword(BaseModel):
    password_actual: str
    password_nueva: str

    @model_validator(mode="after")
    def _validar(self):
        validar_password(self.password_nueva)
        if self.password_nueva == self.password_actual:
            raise ValueError("La contraseña nueva debe ser distinta a la actual")
        return self

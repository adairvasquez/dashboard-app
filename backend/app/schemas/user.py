"""Schemas de usuarios, roles y permisos (entrada y salida de la API)."""
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.core.security import validar_password


# ----- Permisos -----
class PermissionOut(BaseModel):
    id: int
    name: str
    description: str

    class Config:
        from_attributes = True


# ----- Roles -----
class RoleCreate(BaseModel):
    name: str
    description: str = ""
    # Permisos a asignar al rol (deben existir en el sistema).
    permission_names: list[str] = []


class RoleUpdate(BaseModel):
    # El nombre del rol no se edita (los usuarios se asocian por nombre).
    # Solo se permiten cambiar descripción y permisos.
    description: str | None = None
    permission_names: list[str] | None = None


class RoleOut(BaseModel):
    id: int
    name: str
    description: str
    permissions: list[PermissionOut] = []

    class Config:
        from_attributes = True


# ----- Usuarios -----
class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = ""
    password: str = Field(max_length=128)
    role_names: list[str] = ["cajero"]  # roles a asignar al crear

    @model_validator(mode="after")
    def _validar_password(self):
        validar_password(self.password, self.email)
        return self


class UserUpdate(BaseModel):
    # La contraseña NO se cambia aquí: el usuario usa /auth/change-password y el
    # admin usa /users/{id}/reset-password (así queda auditado).
    full_name: str | None = None
    is_active: bool | None = None
    role_names: list[str] | None = None


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    is_active: bool
    created_at: datetime
    roles: list[RoleOut] = []

    class Config:
        from_attributes = True


class MeOut(BaseModel):
    """Datos del usuario autenticado + sus permisos aplanados (para el front)."""
    id: int
    email: EmailStr
    full_name: str
    roles: list[str]
    permissions: list[str]
    must_change_password: bool = False
    session_expires_at: datetime | None = None


class ResetPasswordOut(BaseModel):
    password_temporal: str
    mensaje: str


class AuditOut(BaseModel):
    id: int
    created_at: datetime
    action: str
    success: bool
    user_id: int | None
    email: str
    ip: str
    detail: str

    class Config:
        from_attributes = True

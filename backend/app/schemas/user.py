"""Schemas de usuarios, roles y permisos (entrada y salida de la API)."""
from datetime import datetime

from pydantic import BaseModel, EmailStr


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
    password: str
    role_names: list[str] = ["viewer"]  # roles a asignar al crear


class UserUpdate(BaseModel):
    full_name: str | None = None
    password: str | None = None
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

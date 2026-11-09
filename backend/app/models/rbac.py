"""Modelos de datos: Usuarios, Roles y Permisos (RBAC).

Relaciones:
  - Un usuario tiene muchos roles  (users_roles)
  - Un rol tiene muchos permisos    (roles_permissions)
  - Un rol puede pertenecer a muchos usuarios y un permiso a muchos roles.
"""
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Table, Boolean
from sqlalchemy.orm import relationship

from app.core.database import Base

# ----- Tablas de asociación (muchos a muchos) -----
users_roles = Table(
    "users_roles",
    Base.metadata,
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("role_id", ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
)

roles_permissions = Table(
    "roles_permissions",
    Base.metadata,
    Column("role_id", ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
    Column("permission_id", ForeignKey("permissions.id", ondelete="CASCADE"), primary_key=True),
)


class Permission(Base):
    __tablename__ = "permissions"

    id = Column(Integer, primary_key=True, index=True)
    # Nombre tipo "users:read", "users:write", "dashboard:read"
    name = Column(String, unique=True, nullable=False, index=True)
    description = Column(String, default="")

    roles = relationship("Role", secondary=roles_permissions, back_populates="permissions")


class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False, index=True)  # admin, operador, viewer
    description = Column(String, default="")

    permissions = relationship("Permission", secondary=roles_permissions, back_populates="roles")
    users = relationship("User", secondary=users_roles, back_populates="roles")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, nullable=False, index=True)
    full_name = Column(String, default="")
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    # Si es True, el usuario solo puede cambiar su contraseña hasta que lo haga
    # (primer login del admin, o tras un reset hecho por el admin).
    must_change_password = Column(Boolean, default=False, nullable=False)

    roles = relationship("Role", secondary=users_roles, back_populates="users")

    @property
    def permission_names(self) -> set[str]:
        """Conjunto de todos los permisos que el usuario tiene vía sus roles."""
        perms: set[str] = set()
        for role in self.roles:
            for perm in role.permissions:
                perms.add(perm.name)
        return perms

    @property
    def role_names(self) -> list[str]:
        return [role.name for role in self.roles]

"""Siembra inicial de la base de datos (seed).

Crea los permisos, los roles con sus permisos asignados y un usuario
administrador por defecto. Es idempotente: si ya existen, no los duplica.
"""
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.rbac import Permission, Role, User

# Catálogo de permisos del sistema.
PERMISSIONS = {
    "dashboard:read": "Ver el dashboard",
    "users:read": "Listar y ver usuarios",
    "users:write": "Crear, editar y borrar usuarios",
    "roles:read": "Ver roles y permisos",
    "roles:write": "Crear y definir nuevos roles",
}

# Qué permisos tiene cada rol.
ROLES = {
    "admin": {
        "description": "Acceso total",
        "permissions": [
            "dashboard:read",
            "users:read",
            "users:write",
            "roles:read",
            "roles:write",
        ],
    },
    "manager": {
        "description": "Gestiona usuarios y consulta roles",
        "permissions": ["dashboard:read", "users:read", "users:write", "roles:read"],
    },
    "operador": {
        "description": "Puede operar y ver usuarios, pero no modificarlos",
        "permissions": ["dashboard:read", "users:read", "roles:read"],
    },
    "auditor": {
        "description": "Lectura ampliada: dashboard, usuarios y roles",
        "permissions": ["dashboard:read", "users:read", "roles:read"],
    },
    "viewer": {
        "description": "Solo lectura del dashboard",
        "permissions": ["dashboard:read"],
    },
}


def seed_database(db: Session) -> None:
    # 1) Permisos
    perm_objs: dict[str, Permission] = {}
    for name, desc in PERMISSIONS.items():
        perm = db.query(Permission).filter(Permission.name == name).first()
        if not perm:
            perm = Permission(name=name, description=desc)
            db.add(perm)
            db.flush()
        perm_objs[name] = perm

    # 2) Roles con sus permisos
    role_objs: dict[str, Role] = {}
    for name, data in ROLES.items():
        role = db.query(Role).filter(Role.name == name).first()
        if not role:
            role = Role(name=name, description=data["description"])
            db.add(role)
            db.flush()
        # Asignar permisos (reemplaza para mantenerlos actualizados)
        role.permissions = [perm_objs[p] for p in data["permissions"]]
        role_objs[name] = role

    # 3) Usuario admin inicial
    admin = db.query(User).filter(User.email == settings.FIRST_ADMIN_EMAIL).first()
    if not admin:
        admin = User(
            email=settings.FIRST_ADMIN_EMAIL,
            full_name="Administrador",
            hashed_password=hash_password(settings.FIRST_ADMIN_PASSWORD),
            is_active=True,
        )
        admin.roles = [role_objs["admin"]]
        db.add(admin)

    db.commit()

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
    "users:write": "Crear, editar, resetear y borrar usuarios",
    "roles:read": "Ver roles y permisos",
    "roles:write": "Crear y definir nuevos roles",
    "productos:read": "Ver productos y servicios",
    "productos:write": "Crear y editar productos y servicios",
    "precios:write": "Cambiar precios",
    "ventas:create": "Registrar ventas",
    "tramites:create": "Registrar trámites",
    "reportes:read": "Ver reportes",
    "auditoria:read": "Consultar la bitácora de auditoría",
}

# Qué permisos tiene cada rol (solo dos roles: dueño y cajero).
ROLES = {
    "admin": {
        "description": "Dueño: acceso total",
        "permissions": list(PERMISSIONS.keys()),
    },
    "cajero": {
        "description": "Vende y registra trámites; no edita precios ni borra registros",
        "permissions": [
            "dashboard:read",
            "productos:read",
            "ventas:create",
            "tramites:create",
        ],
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

    # Limpieza: roles antiguos que ya no existen en el diseño y sin usuarios.
    for old in db.query(Role).filter(~Role.name.in_(list(ROLES))).all():
        if not old.users:
            db.delete(old)

    # 3) Usuario admin inicial (debe cambiar su contraseña en el primer login)
    email_admin = settings.FIRST_ADMIN_EMAIL.lower()
    admin = db.query(User).filter(User.email == email_admin).first()
    if not admin:
        admin = User(
            email=email_admin,
            full_name="Administrador",
            hashed_password=hash_password(settings.FIRST_ADMIN_PASSWORD),
            is_active=True,
            must_change_password=True,
        )
        admin.roles = [role_objs["admin"]]
        db.add(admin)

    db.commit()

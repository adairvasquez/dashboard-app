"""Rutas de gestión de roles (protegidas por permisos RBAC).

- GET  /roles  -> listar roles (roles:read o users:write). Lo usa el dashboard
                  para poblar el selector de roles de forma dinámica.
- POST /roles  -> crear un rol nuevo con sus permisos (permiso roles:write).
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_any_permission, require_permission
from app.models.rbac import Permission, Role, User
from app.schemas.user import PermissionOut, RoleCreate, RoleOut

router = APIRouter(prefix="/roles", tags=["roles"])


def _get_permissions(db: Session, names: list[str]) -> list[Permission]:
    if not names:
        return []
    perms = db.query(Permission).filter(Permission.name.in_(names)).all()
    found = {p.name for p in perms}
    missing = set(names) - found
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Permisos inexistentes: {', '.join(sorted(missing))}",
        )
    return perms


@router.get("", response_model=list[RoleOut])
def list_roles(
    db: Session = Depends(get_db),
    # Pueden listar roles quienes administran roles (roles:read) o quienes
    # crean usuarios y necesitan asignarles un rol (users:write).
    _: User = Depends(require_any_permission("roles:read", "users:write")),
):
    return db.query(Role).order_by(Role.id).all()


@router.get("/permissions", response_model=list[PermissionOut])
def list_permissions(
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("roles:read")),
):
    """Catálogo de permisos disponibles (para construir roles en el panel)."""
    return db.query(Permission).order_by(Permission.name).all()


@router.post("", response_model=RoleOut, status_code=status.HTTP_201_CREATED)
def create_role(
    data: RoleCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("roles:write")),
):
    name = data.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="El nombre del rol es obligatorio")
    if db.query(Role).filter(Role.name == name).first():
        raise HTTPException(status_code=400, detail=f"El rol '{name}' ya existe")

    role = Role(
        name=name,
        description=data.description,
        permissions=_get_permissions(db, data.permission_names),
    )
    db.add(role)
    db.commit()
    db.refresh(role)
    return role

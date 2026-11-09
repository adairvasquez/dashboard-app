"""Rutas de gestión de roles (protegidas por permisos RBAC).

- GET  /roles  -> listar roles (roles:read o users:write). Lo usa el dashboard
                  para poblar el selector de roles de forma dinámica.
- POST /roles  -> crear un rol nuevo con sus permisos (permiso roles:write).
- PUT  /roles/{id} -> editar descripción y permisos de un rol (permiso roles:write).
"""
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import log_event
from app.core.database import get_db
from app.core.deps import require_any_permission, require_permission
from app.models.rbac import Permission, Role, User
from app.schemas.user import PermissionOut, RoleCreate, RoleOut, RoleUpdate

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
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_permission("roles:write")),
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
    log_event(db, "role_create", request=request, user_id=actor.id, email=actor.email,
              detail=f"creó el rol {role.name}")
    return role


@router.put("/{role_id}", response_model=RoleOut)
def update_role(
    role_id: int,
    data: RoleUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_permission("roles:write")),
):
    """Edita un rol existente: descripción y/o permisos.

    El nombre del rol no se puede cambiar, porque los usuarios se asocian a los
    roles por nombre y renombrarlos dejaría esas asignaciones inconsistentes.
    """
    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Rol no encontrado")
    if role.name in ("admin", "cajero"):
        raise HTTPException(status_code=400, detail=f"El rol '{role.name}' es del sistema y no se edita")

    if data.description is not None:
        role.description = data.description
    if data.permission_names is not None:
        role.permissions = _get_permissions(db, data.permission_names)

    db.commit()
    db.refresh(role)
    log_event(db, "role_update", request=request, user_id=actor.id, email=actor.email,
              detail=f"editó el rol {role.name}")
    return role

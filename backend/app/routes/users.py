"""Rutas de gestión de usuarios (protegidas por permisos RBAC)."""
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.audit import log_event
from app.core.database import get_db
from app.core.deps import require_permission
from app.core.security import generar_password_temporal, hash_password
from app.core.sessions import revoke_user_sessions
from app.models.auth import UserSession
from app.models.rbac import Role, User
from app.schemas.user import ResetPasswordOut, UserCreate, UserOut, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


def _get_roles(db: Session, names: list[str]) -> list[Role]:
    roles = db.query(Role).filter(Role.name.in_(names)).all()
    found = {r.name for r in roles}
    missing = set(names) - found
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Roles inexistentes: {', '.join(sorted(missing))}",
        )
    return roles


def _otros_admins_activos(db: Session, excluir_id: int) -> int:
    """Cuántos admins activos hay además del usuario indicado."""
    return (
        db.query(User)
        .join(User.roles)
        .filter(Role.name == "admin", User.is_active == True, User.id != excluir_id)  # noqa: E712
        .count()
    )


def _es_admin(user: User) -> bool:
    return "admin" in user.role_names


@router.get("", response_model=list[UserOut])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_permission("users:read")),
):
    return db.query(User).order_by(User.id).all()


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    data: UserCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_permission("users:write")),
):
    email = data.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Ese email ya está registrado")

    user = User(
        email=email,
        full_name=data.full_name,
        hashed_password=hash_password(data.password),
        is_active=True,
        # La contraseña inicial la conoce quien creó la cuenta: se obliga a cambiarla.
        must_change_password=True,
        roles=_get_roles(db, data.role_names),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log_event(db, "user_create", request=request, user_id=actor.id, email=actor.email,
              detail=f"creó a {user.email} con roles {user.role_names}")
    return user


@router.put("/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    data: UserUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_permission("users:write")),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    # No dejar el sistema sin ningún admin activo.
    quita_admin = data.role_names is not None and "admin" not in data.role_names
    desactiva = data.is_active is False
    if _es_admin(user) and (quita_admin or desactiva) and _otros_admins_activos(db, user.id) == 0:
        raise HTTPException(status_code=400, detail="No puedes dejar el sistema sin un admin activo")
    if user.id == actor.id and desactiva:
        raise HTTPException(status_code=400, detail="No puedes desactivarte a ti mismo")

    cambios = []
    if data.full_name is not None:
        user.full_name = data.full_name
        cambios.append("nombre")
    if data.is_active is not None:
        user.is_active = data.is_active
        cambios.append(f"activo={data.is_active}")
    if data.role_names is not None:
        user.roles = _get_roles(db, data.role_names)
        cambios.append(f"roles={data.role_names}")

    db.commit()
    db.refresh(user)
    # Si lo desactivan o le cambian roles, sus sesiones abiertas se cierran.
    if desactiva or data.role_names is not None:
        revoke_user_sessions(db, user.id)
    log_event(db, "user_update", request=request, user_id=actor.id, email=actor.email,
              detail=f"modificó a {user.email}: {', '.join(cambios) or 'sin cambios'}")
    return user


@router.post("/{user_id}/reset-password", response_model=ResetPasswordOut)
def reset_password(
    user_id: int,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_permission("users:write")),
):
    """El admin genera una contraseña temporal para otro usuario.

    Se muestra UNA sola vez; el usuario deberá cambiarla al entrar, y sus
    sesiones abiertas se cierran.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if user.id == actor.id:
        raise HTTPException(status_code=400, detail="Para tu propia contraseña usa 'Cambiar contraseña'")

    temporal = generar_password_temporal()
    user.hashed_password = hash_password(temporal)
    user.must_change_password = True
    db.commit()
    revoke_user_sessions(db, user.id)
    log_event(db, "password_reset", request=request, user_id=actor.id, email=actor.email,
              detail=f"reseteó la contraseña de {user.email}")
    return ResetPasswordOut(
        password_temporal=temporal,
        mensaje="Entrega esta contraseña al usuario; no se volverá a mostrar.",
    )


@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require_permission("users:write")),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if user.id == actor.id:
        raise HTTPException(status_code=400, detail="No puedes borrarte a ti mismo")
    if _es_admin(user) and _otros_admins_activos(db, user.id) == 0:
        raise HTTPException(status_code=400, detail="No puedes borrar al último admin activo")

    email = user.email
    db.query(UserSession).filter(UserSession.user_id == user.id).delete()
    db.delete(user)
    db.commit()
    log_event(db, "user_delete", request=request, user_id=actor.id, email=actor.email,
              detail=f"borró a {email}")
    return {"mensaje": f"Usuario {user_id} eliminado"}

"""Dependencias de FastAPI para autenticación y autorización (RBAC).

- get_current_session: valida la cookie de sesión.
- get_current_user: usuario de esa sesión (permite estar con cambio de clave pendiente).
- get_active_user: igual, pero exige que NO haya cambio de contraseña pendiente.
- require_permission / require_any_permission: exigen permisos RBAC.
"""
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.sessions import get_valid_session
from app.models.auth import UserSession
from app.models.rbac import User


def _no_autenticado() -> HTTPException:
    return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No autenticado")


def get_current_session(request: Request, db: Session = Depends(get_db)) -> UserSession:
    token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    session = get_valid_session(db, token)
    if session is None:
        raise _no_autenticado()
    return session


def get_current_user(
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
) -> User:
    user = db.query(User).filter(User.id == session.user_id).first()
    if user is None or not user.is_active:
        raise _no_autenticado()
    return user


def get_active_user(user: User = Depends(get_current_user)) -> User:
    if user.must_change_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Debes cambiar tu contraseña antes de continuar",
        )
    return user


def require_permission(permission: str):
    """Devuelve una dependencia que exige el permiso indicado."""

    def checker(current_user: User = Depends(get_active_user)) -> User:
        if permission not in current_user.permission_names:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"No tienes el permiso requerido: {permission}",
            )
        return current_user

    return checker


def require_any_permission(*permissions: str):
    """Dependencia que exige al menos UNO de los permisos indicados."""

    def checker(current_user: User = Depends(get_active_user)) -> User:
        if current_user.permission_names.isdisjoint(permissions):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Necesitas alguno de estos permisos: {', '.join(permissions)}",
            )
        return current_user

    return checker

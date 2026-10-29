"""Dependencias de FastAPI para autenticación y autorización (RBAC).

- get_current_user: valida el JWT y devuelve el usuario de la BD.
- require_permission: factory que exige que el usuario tenga cierto permiso.
"""
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.rbac import User

# tokenUrl apunta al endpoint de login (sirve también para la docs de Swagger).
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciales inválidas",
        headers={"WWW-Authenticate": "Bearer"},
    )
    email = decode_access_token(token)
    if email is None:
        raise credentials_exc

    user = db.query(User).filter(User.email == email).first()
    if user is None or not user.is_active:
        raise credentials_exc
    return user


def require_permission(permission: str):
    """Devuelve una dependencia que exige el permiso indicado."""

    def checker(current_user: User = Depends(get_current_user)) -> User:
        if permission not in current_user.permission_names:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"No tienes el permiso requerido: {permission}",
            )
        return current_user

    return checker

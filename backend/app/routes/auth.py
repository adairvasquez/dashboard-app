"""Rutas de autenticación: login y datos del usuario actual (/me)."""
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import create_access_token, verify_password
from app.models.rbac import User
from app.schemas.auth import Token
from app.schemas.user import MeOut

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=Token)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """Login con formulario OAuth2 (username=email, password).

    Compatible con el botón 'Authorize' de Swagger y con el frontend.
    """
    user = db.query(User).filter(User.email == form.username).first()
    if not user or not verify_password(form.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email o contraseña incorrectos",
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Usuario inactivo")

    token = create_access_token(subject=user.email)
    return Token(access_token=token)


@router.get("/me", response_model=MeOut)
def read_me(current_user: User = Depends(get_current_user)):
    """Devuelve el usuario autenticado con sus roles y permisos aplanados."""
    return MeOut(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        roles=current_user.role_names,
        permissions=sorted(current_user.permission_names),
    )

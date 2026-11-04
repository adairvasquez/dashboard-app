"""Rutas de autenticación: login, /me y recuperación de contraseña."""
import logging
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import (
    create_access_token,
    verify_password,
    hash_password,
    generar_reset_token,
    expiracion_reset_token,
)
from app.models.rbac import User
from app.schemas.auth import Token, SolicitudReset, ConfirmarReset
from app.schemas.user import MeOut

logger = logging.getLogger("uvicorn.error")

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


@router.post("/forgot")
def forgot_password(datos: SolicitudReset, db: Session = Depends(get_db)):
    """Solicita recuperación de contraseña.

    Por seguridad responde igual exista o no el email (evita filtrar qué
    correos están registrados). Si existe, genera un token temporal y lo
    'envía' escribiéndolo en los logs (simulación, no hay correo real).
    """
    user = db.query(User).filter(User.email == datos.email).first()
    if user:
        user.reset_token = generar_reset_token()
        user.reset_token_expira = expiracion_reset_token()
        db.commit()
        # Simulación del envío de correo: el token aparece en los logs.
        logger.info(
            "[RESET] Token para %s: %s (expira %s)",
            user.email,
            user.reset_token,
            user.reset_token_expira,
        )
    return {"mensaje": "Si el email existe, se enviaron instrucciones de recuperación."}


@router.post("/reset")
def reset_password(datos: ConfirmarReset, db: Session = Depends(get_db)):
    """Confirma el cambio de contraseña usando el token de recuperación."""
    user = db.query(User).filter(User.reset_token == datos.token).first()

    # Token inexistente, o usuario sin token activo.
    if not user or not user.reset_token:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Token inválido")

    # Token expirado (pasaron más de los 10 minutos).
    if user.reset_token_expira < datetime.utcnow():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Token expirado")

    # Cambiar la contraseña e invalidar el token (un solo uso).
    user.hashed_password = hash_password(datos.nueva_password)
    user.reset_token = None
    user.reset_token_expira = None
    db.commit()

    return {"mensaje": "Contraseña actualizada. Ya puedes iniciar sesión."}

"""Rutas de autenticación: login, logout, /me y cambio de contraseña.

La sesión viaja en una cookie HttpOnly + Secure + SameSite=Lax. El reseteo de
contraseñas lo hace un admin (POST /users/{id}/reset-password); no hay
recuperación pública.
"""
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.core.audit import client_ip, log_event, recent_failures
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import get_current_session, get_current_user
from app.core.security import burn_verify, hash_password, verify_and_update, verify_password
from app.core.sessions import create_session, revoke_session, revoke_user_sessions
from app.models.auth import UserSession
from app.models.rbac import User
from app.schemas.auth import CambiarPassword, LoginRequest
from app.schemas.user import MeOut

router = APIRouter(prefix="/auth", tags=["auth"])

_MSG_LOGIN = "Email o contraseña incorrectos"


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=token,
        max_age=settings.SESSION_ABSOLUTE_HOURS * 3600,
        httponly=True,                    # JS de la página no puede leerla (anti-XSS)
        secure=settings.COOKIE_SECURE,    # solo por HTTPS
        samesite="lax",                   # no se envía desde otros sitios (anti-CSRF)
        path="/",
    )


@router.post("/login")
def login(datos: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email = datos.email.strip().lower()
    ip = client_ip(request)

    # 1) Rate limiting: demasiados fallos recientes por email o por IP.
    ventana = settings.LOGIN_WINDOW_MINUTES
    if (
        recent_failures(db, minutes=ventana, email=email) >= settings.LOGIN_MAX_FAILS_PER_EMAIL
        or recent_failures(db, minutes=ventana, ip=ip) >= settings.LOGIN_MAX_FAILS_PER_IP
    ):
        log_event(db, "login_blocked", request=request, email=email, success=False,
                  detail="Demasiados intentos fallidos")
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
            headers={"Retry-After": str(ventana * 60)},
        )

    # 2) Verificación (mismo coste exista o no el usuario).
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        burn_verify()
        ok, nuevo_hash = False, None
    else:
        ok, nuevo_hash = verify_and_update(datos.password, user.hashed_password)

    if not ok or not user.is_active:
        motivo = "usuario inexistente" if user is None else ("usuario inactivo" if ok else "contraseña incorrecta")
        log_event(db, "login_fail", request=request, user_id=user.id if user else None,
                  email=email, success=False, detail=motivo)
        # Mensaje genérico: no revela si el email existe ni si está inactivo.
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=_MSG_LOGIN)

    # 3) Éxito: migrar hash antiguo (bcrypt -> argon2) si hace falta.
    if nuevo_hash:
        user.hashed_password = nuevo_hash
        db.commit()

    token = create_session(db, user.id, ip=ip, user_agent=request.headers.get("user-agent", ""))
    _set_cookie(response, token)
    log_event(db, "login_ok", request=request, user_id=user.id, email=email)
    return {"mensaje": "Sesión iniciada", "must_change_password": user.must_change_password}


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    session: UserSession = Depends(get_current_session),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    revoke_session(db, session)
    log_event(db, "logout", request=request, user_id=user.id, email=user.email)
    response.delete_cookie(settings.SESSION_COOKIE_NAME, path="/")
    return {"mensaje": "Sesión cerrada"}


@router.get("/me", response_model=MeOut)
def read_me(
    current_user: User = Depends(get_current_user),
    session: UserSession = Depends(get_current_session),
):
    """Usuario autenticado con roles y permisos aplanados."""
    return MeOut(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        roles=current_user.role_names,
        permissions=sorted(current_user.permission_names),
        must_change_password=current_user.must_change_password,
        session_expires_at=session.expires_at,
    )


@router.post("/change-password")
def change_password(
    datos: CambiarPassword,
    request: Request,
    current_user: User = Depends(get_current_user),
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    """El propio usuario cambia su contraseña (también sirve para el cambio forzado)."""
    if not verify_password(datos.password_actual, current_user.hashed_password):
        log_event(db, "password_change", request=request, user_id=current_user.id,
                  email=current_user.email, success=False, detail="contraseña actual incorrecta")
        raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta")

    current_user.hashed_password = hash_password(datos.password_nueva)
    current_user.must_change_password = False
    db.commit()
    # Cierra las demás sesiones (por si alguien más tenía la clave vieja).
    revoke_user_sessions(db, current_user.id, except_id=session.id)
    log_event(db, "password_change", request=request, user_id=current_user.id, email=current_user.email)
    return {"mensaje": "Contraseña actualizada"}

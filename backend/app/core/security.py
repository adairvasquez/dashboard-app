"""Utilidades de seguridad: hashing de contraseñas, política de contraseñas
y tokens de sesión."""
import hashlib
import secrets

from passlib.context import CryptContext

# argon2 (id) es el hash por defecto. bcrypt queda solo para VERIFICAR hashes
# antiguos; al iniciar sesión con uno se re-hashea a argon2 (ver verify_and_update).
pwd_context = CryptContext(
    schemes=["argon2", "bcrypt"],
    default="argon2",
    deprecated=["bcrypt"],
)

# Hash falso para igualar el tiempo de respuesta cuando el email no existe
# (evita que se pueda adivinar qué emails existen midiendo tiempos).
_DUMMY_HASH = pwd_context.hash("contraseña-falsa-para-igualar-tiempos")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def verify_and_update(plain: str, hashed: str) -> tuple[bool, str | None]:
    """Verifica y, si el hash es antiguo (bcrypt), devuelve uno nuevo (argon2)."""
    return pwd_context.verify_and_update(plain, hashed)


def burn_verify() -> None:
    """Hace el mismo trabajo que una verificación real (para emails inexistentes)."""
    pwd_context.verify("x", _DUMMY_HASH)


# ----- Política de contraseñas -----
MIN_PASSWORD_LENGTH = 10
_COMUNES = {
    "1234567890", "12345678910", "password12", "contraseña1", "qwertyuiop",
    "abcdefghij", "0123456789", "admin12345", "password123", "contraseña123",
    "1q2w3e4r5t", "papeleria123",
}


def validar_password(password: str, email: str = "") -> str:
    """Devuelve la contraseña si cumple la política; si no, lanza ValueError."""
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres")
    if len(password) > 128:
        raise ValueError("La contraseña es demasiado larga (máx. 128)")
    if password.lower() in _COMUNES or len(set(password)) < 5:
        raise ValueError("La contraseña es demasiado común o simple")
    if email and password.lower() == email.lower():
        raise ValueError("La contraseña no puede ser igual al email")
    if password.isdigit() or password.isalpha():
        raise ValueError("Combina letras y números (o símbolos)")
    return password


def generar_password_temporal() -> str:
    """Contraseña temporal aleatoria para resets hechos por el admin."""
    # 'A1' al final garantiza mezcla de letras y números con la política.
    return secrets.token_urlsafe(12) + "A1"


# ----- Tokens de sesión -----
def generar_session_token() -> str:
    """ID de sesión aleatorio e impredecible (256 bits)."""
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    """Lo que guardamos en BD: el SHA-256 del token, nunca el token."""
    return hashlib.sha256(token.encode()).hexdigest()

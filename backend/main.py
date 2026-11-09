"""Punto de entrada del backend (FastAPI).

Al arrancar:
  1. Crea las tablas (si no existen) y aplica la mini-migración de columnas.
  2. Ejecuta el seed (permisos, roles admin/cajero y usuario admin inicial).
Luego registra las rutas.
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import inspect, text

from app.core.database import Base, SessionLocal, engine
from app.core.seed import seed_database
from app.models import auth as auth_models  # noqa: F401  (registra sesiones y auditoría)
from app.models import producto  # noqa: F401  (registra la tabla productos)
from app.models import rbac  # noqa: F401  (registra los modelos en Base)
from app.routes import audit, auth, dashboard, productos, roles, users

# Cabecera que el frontend debe enviar en toda petición que modifica datos.
# Un sitio externo no puede añadirla sin permiso CORS (que no concedemos): es
# la defensa CSRF complementaria a SameSite=Lax.
CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "fetch"
METODOS_SEGUROS = {"GET", "HEAD", "OPTIONS"}


def migrar_columnas() -> None:
    """Añade columnas nuevas a tablas existentes (create_all no las altera).

    Mini-migración para no tener que borrar la BD al desplegar. Para cambios
    mayores conviene Alembic.
    """
    insp = inspect(engine)
    if "users" in insp.get_table_names():
        columnas = {c["name"] for c in insp.get_columns("users")}
        if "must_change_password" not in columnas:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT 0"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    migrar_columnas()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


# Sin /docs ni /openapi.json: el backend no necesita exponer su esquema.
app = FastAPI(
    title="POS - API",
    version="2.0.0",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.middleware("http")
async def seguridad(request: Request, call_next):
    if request.method not in METODOS_SEGUROS and request.headers.get(CSRF_HEADER) != CSRF_VALUE:
        return JSONResponse(status_code=403, content={"detail": "Petición rechazada (CSRF)"})
    response = await call_next(request)
    # Las respuestas de la API contienen datos de sesión/usuario: que no se cacheen.
    response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(roles.router)
app.include_router(productos.router)
app.include_router(dashboard.router)
app.include_router(audit.router)


@app.get("/health", tags=["health"])
def health():
    """Healthcheck simple."""
    return {"status": "ok"}

"""Punto de entrada del backend (FastAPI).

Al arrancar:
  1. Crea las tablas en SQLite (si no existen).
  2. Ejecuta el seed (permisos, roles y usuario admin).
Luego registra las rutas de auth, users y dashboard.
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.seed import seed_database
from app.models import rbac  # noqa: F401  (importa los modelos para registrarlos en Base)
from app.routes import auth, dashboard, roles, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    # --- startup ---
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield
    # --- shutdown --- (nada que limpiar con SQLite)


app = FastAPI(title="Dashboard Operaciones - API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rutas
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(roles.router)
app.include_router(dashboard.router)


@app.get("/health", tags=["health"])
def health():
    """Healthcheck simple."""
    return {"status": "ok"}

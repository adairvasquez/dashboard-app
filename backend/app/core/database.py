"""Conexión a la base de datos con SQLAlchemy.

Define el engine, la fábrica de sesiones y la Base declarativa de la que
heredan todos los modelos. También expone get_db() como dependencia de FastAPI.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import settings

# check_same_thread=False es necesario para SQLite cuando lo usa FastAPI
# (varias peticiones pueden tocar la conexión desde hilos distintos).
connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(settings.DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """Dependencia de FastAPI: entrega una sesión y la cierra al terminar."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

"""Ruta del dashboard: métricas básicas para el inicio de operaciones."""
from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_permission
from app.models.producto import Producto
from app.models.rbac import Permission, Role, User

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("dashboard:read")),
):
    """Resumen con métricas del sistema para arrancar operaciones."""
    return {
        "bienvenida": f"Hola {current_user.full_name or current_user.email}",
        "tu_rol": current_user.role_names,
        "metricas": {
            "usuarios_totales": db.query(User).count(),
            "usuarios_activos": db.query(User).filter(User.is_active == True).count(),  # noqa: E712
            "roles_definidos": db.query(Role).count(),
            "permisos_definidos": db.query(Permission).count(),
            "productos_activos": db.query(Producto).filter(Producto.is_active == True).count(),  # noqa: E712
            "productos_stock_bajo": db.query(Producto)
            .filter(Producto.is_active == True, Producto.stock <= Producto.stock_minimo)  # noqa: E712
            .count(),
        },
        "hora_servidor": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }

# Proyecto: Dashboard de Operaciones (práctica DevOps)

> Steering siempre activo para este workspace. Describe QUÉ es la app.
> El progreso de las prácticas vive en `avances.md`; el cómo-trabajar en `desarrollo.md`.

## Qué es

Aplicación web de práctica con **login, usuarios, roles y permisos (RBAC)** y un
dashboard básico de operaciones. Es un proyecto personal para aprender el stack
DevOps (Docker, Compose, y de ahí hacia AWS/K8s), no un producto real.

- Ruta: `/Users/leiver.vasquez/Documents/Practicas-devops/dashboard-app`
- Repo en `main`. Flujo relajado (prácticas), commits incrementales.

## Stack

- **Backend:** FastAPI + SQLAlchemy + SQLite. Auth con JWT, contraseñas con bcrypt.
- **Frontend:** HTML/CSS/JS vanilla, servidos por un proxy en Python puro
  (`app_server.py`) que además reenvía `/api/*` al backend.
- **Orquestación:** Docker Compose. El backend vive en red interna (no expone
  puerto al host); el frontend es el único público (8080 -> 80).

## Estructura

```
dashboard-app/
├── docker-compose.yml            # definición base (producción/despliegue)
├── docker-compose.override.yml   # SOLO dev: hot reload + bind mounts
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── main.py                   # arranque: crea tablas + seed + rutas
│   └── app/
│       ├── core/                 # config, database, security, deps, seed
│       ├── models/rbac.py        # User, Role, Permission (+ tablas puente)
│       ├── schemas/              # contratos Pydantic (auth.py, user.py)
│       └── routes/               # auth, users, roles, dashboard
└── frontend/
    ├── Dockerfile
    ├── app_server.py             # estáticos + proxy /api -> backend
    ├── login.html / dashboard.html
    ├── css/style.css
    └── js/                       # auth.js, login.js, dashboard.js
```

## Modelo RBAC (mental)

- **Usuario** tiene uno o varios **roles**.
- **Rol** agrupa **permisos** (ej. `dashboard:read`, `users:read`, `roles:write`).
- Los endpoints protegidos exigen un permiso concreto vía dependencias
  (`require_permission("...")` / `require_any_permission(...)`).
- Los usuarios se asocian a roles **por nombre**, por eso el nombre de un rol
  NO se edita (renombrarlo dejaría usuarios huérfanos).

## Acceso de prueba (seed)

- Admin sembrado: `admin@local.com` / `admin123`.
- Entrar siempre por `http://localhost:8080/login.html` (no directo al dashboard).

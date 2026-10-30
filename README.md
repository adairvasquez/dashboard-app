# Dashboard de Operaciones

Aplicación web con **inicio de sesión, usuarios, roles y permisos (RBAC)** y un
dashboard básico para inicio de operaciones. Todo orquestado con Docker Compose.

## Stack

- **Backend:** FastAPI + SQLAlchemy + SQLite. Autenticación JWT, contraseñas con bcrypt.
- **Frontend:** HTML/CSS/JS vanilla servidos por un proxy en Python puro.
- **Orquestación:** Docker Compose (backend aislado en red interna; frontend público).

## Estructura

```
dashboard-app/
├── docker-compose.yml
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── main.py                 # arranque: crea tablas + seed + rutas
│   └── app/
│       ├── core/               # config, base de datos, seguridad, deps, seed
│       ├── models/             # modelos RBAC (User, Role, Permission)
│       ├── schemas/            # contratos Pydantic
│       └── routes/             # auth, users, dashboard
└── frontend/
    ├── Dockerfile
    ├── app_server.py           # servidor estático + proxy /api -> backend
    ├── login.html
    ├── dashboard.html
    ├── css/style.css
    └── js/                     # auth.js, login.js, dashboard.js
```

## Cómo levantarlo

```bash
docker compose up -d --build
```

Luego abre **http://localhost:8080**

Usuario inicial (seed):

- **Email:** `admin@local.com`
- **Contraseña:** `admin123`

> Cambia estas credenciales y `SECRET_KEY` en `docker-compose.yml` para un uso real.

## Roles y permisos

| Rol       | dashboard:read | users:read | users:write | roles:read |
|-----------|:--------------:|:----------:|:-----------:|:----------:|
| admin     | ✅ | ✅ | ✅ | ✅ |
| operador  | ✅ | ✅ | ❌ | ✅ |
| viewer    | ✅ | ❌ | ❌ | ❌ |

El frontend muestra u oculta la gestión de usuarios según los permisos del
usuario autenticado, y el backend los valida en cada endpoint.

## Endpoints principales

| Método | Ruta                 | Permiso         |
|--------|----------------------|-----------------|
| POST   | `/auth/login`        | público         |
| GET    | `/auth/me`           | autenticado     |
| GET    | `/dashboard/summary` | `dashboard:read`|
| GET    | `/users`             | `users:read`    |
| POST   | `/users`             | `users:write`   |
| PUT    | `/users/{id}`        | `users:write`   |
| DELETE | `/users/{id}`        | `users:write`   |

La documentación interactiva (Swagger) del backend está en
`http://localhost:8080/api/docs` vía proxy, o directamente dentro del contenedor
en el puerto 8000.

## Parar y limpiar

```bash
docker compose down          # para los contenedores
docker compose down -v       # además borra el volumen (resetea la BD)
```
## Practica de cambios y flujos
No Vamos a generar un conflicto
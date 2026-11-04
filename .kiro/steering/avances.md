# Avances de las prácticas

> Steering siempre activo. Bitácora del progreso: qué se ha construido y
> aprendido. Se va actualizando a medida que avanzan las prácticas.
> El QUÉ de la app está en `proyecto.md`; el CÓMO trabajar en `desarrollo.md`.

## Resumen

Hemos construido una app completa de login + RBAC + dashboard, orquestada con
Docker Compose, y le hemos ido añadiendo funciones y puliendo errores. El foco
de las prácticas es **aprender DevOps** (Docker, Compose, y de ahí a AWS/K8s),
usando esta app como banco de pruebas.

## Hitos construidos

1. **Base de la app (login + RBAC + dashboard).**
   Backend FastAPI con JWT y bcrypt, modelo User/Role/Permission, frontend
   vanilla servido por un proxy Python, todo en Docker Compose con el backend
   en red interna y solo el frontend expuesto.

2. **Mejoras de UI:** modo oscuro (toggle con iconos SVG sol/luna), colores,
   hovers, SVG en el login.

3. **Hot reload en desarrollo (`docker-compose.override.yml`).**
   - Backend: bind mount de `./backend` + `uvicorn --reload`.
   - Frontend: bind mount de los estáticos (refrescar el navegador basta).
   - Decisión clave: el override no monta sobre `/data`, así la BD (`db-data`)
     queda intacta. Se eligió un override en vez de tocar el compose base para
     que producción siga sin reload.

4. **Edición de roles (función nueva).**
   - Backend: endpoint `PUT /roles/{id}` que edita descripción y permisos
     (requiere `roles:write`). Schema `RoleUpdate`. Decisión: el nombre del rol
     NO se edita (los usuarios se asocian por nombre), ni se tocan roles del
     sistema, para no dejar asignaciones inconsistentes.
   - Frontend: botón "Editar" por fila (solo si el usuario tiene `roles:write`),
     que rellena el formulario con los datos del rol y marca sus permisos; el
     submit decide POST (crear) o PUT (editar) según el estado `rolEnEdicion`.
     Verificado end-to-end (edita y persiste).

5. **Mejor manejo de errores en el frontend.**
   - `mensajeDeError()` interpreta tanto `detail` string (errores de negocio,
     `400`) como `detail` array (validación `422` de Pydantic) y muestra qué
     campo falló. Aplicado a crear usuario, crear/editar rol y borrar usuario.
   - Validación previa al alta de usuario (email con `@`, rol seleccionado)
     para evitar viajes innecesarios al backend.

6. **Recuperación de contraseña ("¿Olvidaste tu contraseña?").**
   - Backend: `POST /auth/forgot` (genera token y lo escribe en los logs como
     "correo simulado"; responde SIEMPRE el mismo mensaje exista o no el email,
     para evitar enumeración de usuarios) y `POST /auth/reset` (valida token y
     expiración, cambia la contraseña con bcrypt e invalida el token: un solo uso).
   - Modelo: `User.reset_token` y `User.reset_token_expira` (token válido 10 min).
     Helpers en `core/security.py`: `generar_reset_token()` (usa `secrets`) y
     `expiracion_reset_token()`. Schemas: `SolicitudReset`, `ConfirmarReset`
     (nueva contraseña mínimo 6 caracteres).
   - Frontend: enlace en `login.html` que abre un panel de 2 pasos (pedir token →
     pegar token + nueva contraseña) manejado en `login.js`.
   - Se quitó del login el texto que mostraba `admin@local.com / admin123`.
   - Verificado end-to-end con curl (incluido que reusar el token falla).

7. **Flujo de ramas y promoción entre entornos (Git).**
   - Escalera: `int-test` (feature) → `deploy_dev` → `deploy_qa` → `main` (prod)
     vía Pull Request (`gh pr create --base main --head deploy_qa`).
   - Practicado: conflictos de merge (misma línea en dos ramas), `git merge`,
     `git fetch --prune`, borrar ramas local y remoto, push rechazado por
     `fetch first`.

## Bugs resueltos (y su lección)

- **`no such column: users.reset_token` al arrancar.** Se añadieron columnas al
  modelo pero la tabla SQLite ya existía; `create_all()` crea tablas nuevas pero
  NO altera las existentes. Fix en práctica: `docker compose down -v` y volver a
  levantar (en producción se usarían migraciones, p. ej. Alembic).

- **`IndentationError` por indentación mezclada** al pegar código (6 espacios en
  vez de 4, imports duplicados). Lección: Python exige indentación consistente;
  validar con `python -m py_compile` antes de levantar.

- **`ReferenceError: can't access 'ICON_SOL' before initialization`.**
  Se llamaba a `inicializarTema()` antes de declarar las `const` de los iconos.
  Las `const` no tienen hoisting (zona muerta temporal) → rompía todo el script.
  Fix: declarar los iconos al inicio del archivo.

- **`422` al crear usuario.** Era el `email` vacío/ inválido (`EmailStr`).
  El alert mostraba `[object Object]` porque no se formateaba el array de
  `detail`. Fix: `mensajeDeError()` + validación previa.

- **`.gitignore` roto por sangría.** Tenía 3 espacios al inicio de cada línea;
  en `.gitignore` los espacios iniciales son parte del patrón, así que NINGÚN
  patrón funcionaba (ni `__pycache__/`, ni `.DS_Store`, ni `.env` → riesgo de
  subir secretos). Fix: reescrito sin sangría; verificado con `git check-ignore`.

## Conceptos DevOps practicados

- Imágenes y contenedores Docker; un servicio por contenedor.
- Docker Compose: varios servicios, red interna vs. puerto público, volúmenes
  con nombre (persistencia de la BD) vs. bind mounts (código en vivo).
- `docker-compose.override.yml`: separar config de dev (reload) de la base.
- Hot reload con `uvicorn --reload` + `watchfiles`.
- Depuración por logs (`docker compose logs -f`) y por la API con `curl` + token.
- Git: ramas por entorno, merges, resolución de conflictos, PRs con `gh`,
  limpieza de ramas (`branch -d`, `push origin --delete`, `fetch --prune`).
- Esquema de BD vs. modelo: por qué hacen falta migraciones.

## Próximos pasos (ideas / pendientes)

- (Pendiente de decidir por Leiver.) Según el roadmap, lo siguiente del stack
  apunta hacia AWS (IAM, ECR, VPC, EKS/Fargate) y CI con Jenkins.
- Posible: tests automatizados del backend; endpoint de borrar rol; paginación.
- Idea pendiente: notas/comentarios en el dashboard (muro global, con borrado
  solo por autor).
- Mejora futura de la recuperación: envío real por correo (SMTP) y migraciones
  con Alembic en lugar de recrear la BD.

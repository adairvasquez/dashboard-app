# Cómo trabajar en el proyecto (dev)

> Steering siempre activo. Describe el CÓMO: levantar, probar, depurar.

## Levantar en modo desarrollo (con hot reload)

```bash
docker compose up --build      # primera vez o si cambian deps/Dockerfile
docker compose up              # siguientes veces
docker compose up -d           # en segundo plano
```

Luego abrir: `http://localhost:8080/login.html`
Login: `admin@local.com` + la contraseña de `FIRST_ADMIN_PASSWORD` en tu `.env`
(en el primer login te obliga a cambiarla). Los secretos viven en `.env` (ver `.env.example`).

El hot reload lo da `docker-compose.override.yml` (Compose lo carga solo):
- **Backend:** monta `./backend` como volumen y arranca `uvicorn ... --reload`.
  Al editar un `.py`, uvicorn reinicia solo (usa `watchfiles`, ya incluido en
  `uvicorn[standard]`).
- **Frontend:** monta los estáticos como volumen. Como el servidor lee los
  archivos en cada petición, basta con **refrescar el navegador**
  (`Cmd+Shift+R` la primera vez, por caché).
- Importante: el override NO monta sobre `/data`, así el volumen `db-data`
  (la BD SQLite) sigue intacto.

## Levantar SIN reload (como en despliegue real)

```bash
docker compose -f docker-compose.yml up -d    # ignora el override
```

## Comandos útiles

```bash
docker compose logs -f            # logs en vivo (ambos servicios)
docker compose logs -f backend    # solo backend
docker compose ps                 # ver estado
docker compose down               # parar (conserva la BD)
docker compose down -v            # parar y BORRAR la BD (re-siembra el seed)
```

## Depurar / verificar sin navegador

La sesión es una cookie HttpOnly (no hay token en el JS). Con curl se usa un
"cookie jar" (`-c` guarda, `-b` envía) y la cabecera anti-CSRF `X-Requested-With: fetch`
en toda petición que no sea GET:

```bash
J=/tmp/jar.txt
curl -s -c $J -X POST http://localhost:8080/api/auth/login \
  -H "X-Requested-With: fetch" -H "Content-Type: application/json" \
  -d '{"email":"admin@local.com","password":"<tu-clave>"}'

curl -s -b $J http://localhost:8080/api/auth/me
```

Auditoría (solo admin): `GET /api/audit?only_failed=true`.

## Resetear la contraseña de un usuario

No hay recuperación pública. El admin usa el botón "Resetear contraseña" en la
tabla de usuarios (o `POST /users/{id}/reset-password`): genera una clave
temporal que se muestra una vez y el usuario debe cambiarla al entrar.

## Notas y trampas conocidas (lecciones de las prácticas)

- **Cambiar el modelo no altera la BD existente:** al añadir columnas a un
  modelo SQLAlchemy sale `no such column`. En desarrollo: `docker compose down -v`
  y levantar de nuevo (re-siembra). Validar sintaxis Python con
  `docker compose exec backend python -m py_compile <archivo>`.

- **No entrar directo a `/dashboard.html`:** sin token válido no carga datos.
  Entrar por `/login.html` para obtener un token nuevo.
- **`const` no tiene hoisting:** usar una `const` antes de su línea de
  declaración lanza "can't access lexical declaration before initialization"
  y rompe TODO el script. Declarar constantes antes de usarlas.
- **FastAPI `422` = validación Pydantic:** el campo `detail` viene como *lista*
  de objetos (no string). El frontend tiene `mensajeDeError()` que formatea
  tanto el caso string (errores de negocio, `400`) como el array (`422`).
- **En zsh, `UID` es variable reservada:** no usarla como nombre de variable en
  scripts (usar `USERID`, etc.).
- **`api/...` devolviendo `401` sin login es correcto** (endpoint existe, pide token).

## Estado de git

- Flujo de promoción: `int-test` (feature) → `deploy_dev` → `deploy_qa` → PR a
  `main` (prod). A `main` solo se entra por Pull Request, nunca con push directo.
- `deploy_dev`, `deploy_qa` y `main` son ramas permanentes; las ramas de feature
  se borran (local y remoto) cuando ya están integradas en main.
- Tip: usar `git merge <rama> -m "msg"` para evitar que se abra `vi`.
- No hacer commit automáticamente; lo decide el usuario.
- `.gitignore` ya ignora `__pycache__/`, `.DS_Store`, `.env`, `venv/`, `*.log`.

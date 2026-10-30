// Lógica del dashboard: carga datos del usuario, métricas y gestión de usuarios.

exigirSesion();

// --- Iconos SVG de estado para la tabla de usuarios ---
const ICON_OK = `<span class="estado estado-ok" title="Activo"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-label="Activo"><polyline points="20 6 9 17 4 12"></polyline></svg></span>`;
const ICON_NO = `<span class="estado estado-no" title="Inactivo"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-label="Inactivo"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></span>`;

// --- Modo oscuro: aplicar tema guardado antes de pintar y preparar el toggle ---
inicializarTema();

let yo = null; // datos del usuario actual (roles y permisos)

document.getElementById("logoutBtn").addEventListener("click", cerrarSesion);

// Arranque de la página
init();

async function init() {
    try {
        await cargarPerfil();
        await cargarResumen();

        // Mostrar la sección de usuarios solo si tiene permiso de lectura
        if (yo.permissions.includes("users:read")) {
            document.getElementById("seccionUsuarios").classList.remove("oculto");
            await cargarUsuarios();

            // Mostrar controles de escritura solo si puede escribir
            if (yo.permissions.includes("users:write")) {
                await cargarRolesEnSelect();
                prepararAltaUsuarios();
            }
        }

        // Configuración de roles: visible si puede leer roles
        if (yo.permissions.includes("roles:read")) {
            prepararConfiguracion();
        }
    } catch (err) {
        console.error(err);
    }
}

async function cargarPerfil() {
    const resp = await apiFetch("/auth/me");
    yo = await resp.json();
    document.getElementById("userLabel").textContent =
        `${yo.email} (${yo.roles.join(", ") || "sin rol"})`;
}

async function cargarResumen() {
    const resp = await apiFetch("/dashboard/summary");
    if (!resp.ok) return;
    const data = await resp.json();

    document.getElementById("saludo").textContent = data.bienvenida;

    const m = data.metricas;
    const tarjetas = [
        { label: "Usuarios totales", valor: m.usuarios_totales },
        { label: "Usuarios activos", valor: m.usuarios_activos },
        { label: "Roles definidos", valor: m.roles_definidos },
        { label: "Permisos definidos", valor: m.permisos_definidos },
        { label: "Hora del servidor", valor: data.hora_servidor },
    ];

    document.getElementById("metricas").innerHTML = tarjetas
        .map((t) => `<div class="card metrica"><span class="valor">${t.valor}</span><span class="label">${t.label}</span></div>`)
        .join("");
}

async function cargarUsuarios() {
    const resp = await apiFetch("/users");
    if (!resp.ok) return;
    const usuarios = await resp.json();
    const puedeEscribir = yo.permissions.includes("users:write");

    document.getElementById("tbodyUsuarios").innerHTML = usuarios
        .map((u) => {
            const roles = u.roles.map((r) => r.name).join(", ");
            const borrar = puedeEscribir
                ? `<button class="btn-danger" onclick="borrarUsuario(${u.id})">Borrar</button>`
                : "";
            return `<tr>
                <td>${u.id}</td>
                <td>${u.email}</td>
                <td>${u.full_name || "-"}</td>
                <td>${roles}</td>
                <td>${u.is_active ? ICON_OK : ICON_NO}</td>
                <td>${borrar}</td>
            </tr>`;
        })
        .join("");
}

async function cargarRolesEnSelect() {
    const select = document.getElementById("nuRol");
    try {
        const resp = await apiFetch("/roles");
        if (!resp.ok) {
            console.warn("No se pudieron cargar los roles (HTTP " + resp.status + ")");
            return;
        }
        const roles = await resp.json();
        if (!roles.length) return;
        select.innerHTML = roles
            .map((r) => `<option value="${r.name}">${r.name}</option>`)
            .join("");
    } catch (err) {
        console.error("No se pudieron cargar los roles", err);
    }
}

function prepararAltaUsuarios() {
    const btnNuevo = document.getElementById("btnNuevo");
    const form = document.getElementById("formUsuario");

    btnNuevo.classList.remove("oculto");
    btnNuevo.addEventListener("click", () => form.classList.remove("oculto"));
    document.getElementById("cancelarNuevo").addEventListener("click", () => form.classList.add("oculto"));

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
            email: document.getElementById("nuEmail").value,
            full_name: document.getElementById("nuNombre").value,
            password: document.getElementById("nuPass").value,
            role_names: [document.getElementById("nuRol").value],
        };

        const resp = await apiFetch("/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });

        if (resp.ok) {
            form.reset();
            form.classList.add("oculto");
            await cargarUsuarios();
            await cargarResumen();
        } else {
            const data = await resp.json().catch(() => ({}));
            alert(data.detail || "No se pudo crear el usuario");
        }
    });
}

// ---------- Configuración · Roles ----------

function prepararConfiguracion() {
    const btnConfig = document.getElementById("btnConfig");
    const seccion = document.getElementById("seccionConfig");

    btnConfig.classList.remove("oculto");
    btnConfig.addEventListener("click", async () => {
        const visible = !seccion.classList.contains("oculto");
        if (visible) {
            seccion.classList.add("oculto");
            return;
        }
        seccion.classList.remove("oculto");
        await cargarRoles();
        if (yo.permissions.includes("roles:write")) {
            await prepararAltaRoles();
        }
        seccion.scrollIntoView({ behavior: "smooth" });
    });
}

async function cargarRoles() {
    const resp = await apiFetch("/roles");
    if (!resp.ok) return;
    const roles = await resp.json();

    document.getElementById("tbodyRoles").innerHTML = roles
        .map((r) => {
            const permisos = r.permissions.map((p) => p.name).join(", ") || "-";
            return `<tr>
                <td>${r.id}</td>
                <td>${r.name}</td>
                <td>${r.description || "-"}</td>
                <td>${permisos}</td>
            </tr>`;
        })
        .join("");
}

let altaRolesLista = false; // evita registrar los listeners más de una vez

async function prepararAltaRoles() {
    const btnNuevo = document.getElementById("btnNuevoRol");
    const form = document.getElementById("formRol");
    btnNuevo.classList.remove("oculto");

    // Poblar los checkboxes de permisos disponibles (una sola vez)
    const fieldset = document.getElementById("nrPermisos");
    if (fieldset.querySelectorAll("input").length === 0) {
        try {
            const resp = await apiFetch("/roles/permissions");
            if (resp.ok) {
                const permisos = await resp.json();
                fieldset.insertAdjacentHTML(
                    "beforeend",
                    permisos
                        .map(
                            (p) =>
                                `<label class="perm-item"><input type="checkbox" value="${p.name}"> ${p.name}</label>`
                        )
                        .join("")
                );
            }
        } catch (err) {
            console.error("No se pudieron cargar los permisos", err);
        }
    }

    if (altaRolesLista) return;
    altaRolesLista = true;

    btnNuevo.addEventListener("click", () => form.classList.remove("oculto"));
    document.getElementById("cancelarRol").addEventListener("click", () => form.classList.add("oculto"));

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const permisosSeleccionados = Array.from(
            document.querySelectorAll("#nrPermisos input:checked")
        ).map((chk) => chk.value);

        const payload = {
            name: document.getElementById("nrNombre").value,
            description: document.getElementById("nrDesc").value,
            permission_names: permisosSeleccionados,
        };

        const resp = await apiFetch("/roles", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });

        if (resp.ok) {
            form.reset();
            form.classList.add("oculto");
            await cargarRoles();
            await cargarResumen();
            // Si el formulario de usuarios está activo, refrescar su selector
            if (yo.permissions.includes("users:write")) {
                await cargarRolesEnSelect();
            }
        } else {
            const data = await resp.json().catch(() => ({}));
            alert(data.detail || "No se pudo crear el rol");
        }
    });
}

// Expuesta en window porque se llama desde el onclick del HTML generado.
window.borrarUsuario = async function (id) {
    if (!confirm(`¿Borrar el usuario ${id}?`)) return;
    const resp = await apiFetch(`/users/${id}`, { method: "DELETE" });
    if (resp.ok) {
        await cargarUsuarios();
        await cargarResumen();
    } else {
        const data = await resp.json().catch(() => ({}));
        alert(data.detail || "No se pudo borrar");
    }
};

// ---------- Modo oscuro ----------
// La aplicación del tema vive en auth.js (aplicarTemaGuardado), compartida con el login.
// Aquí añadimos el botón-toggle propio del dashboard.

// Iconos para el botón de tema
const ICON_LUNA = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
const ICON_SOL = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

function pintarIconoTema(tema) {
    const btn = document.getElementById("btnTema");
    if (!btn) return;
    // En oscuro mostramos el sol (para volver a claro) y viceversa.
    btn.innerHTML = tema === "dark" ? ICON_SOL : ICON_LUNA;
    btn.setAttribute(
        "aria-label",
        tema === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
    );
}

// Se llama al cargar: aplica el tema y engancha el toggle del dashboard.
function inicializarTema() {
    const tema = aplicarTemaGuardado(); // definida en auth.js
    pintarIconoTema(tema);

    const btn = document.getElementById("btnTema");
    if (btn) {
        btn.addEventListener("click", () => {
            const actual =
                document.documentElement.getAttribute("data-theme") === "dark"
                    ? "dark"
                    : "light";
            const nuevo = actual === "dark" ? "light" : "dark";
            localStorage.setItem(TEMA_KEY, nuevo); // TEMA_KEY definida en auth.js
            if (nuevo === "dark") {
                document.documentElement.setAttribute("data-theme", "dark");
            } else {
                document.documentElement.removeAttribute("data-theme");
            }
            pintarIconoTema(nuevo);
        });
    }
}

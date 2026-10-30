// Lógica del dashboard: carga datos del usuario, métricas y gestión de usuarios.

exigirSesion();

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
                <td>${u.is_active ? "✅" : "❌"}</td>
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

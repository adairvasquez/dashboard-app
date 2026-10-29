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
                prepararAltaUsuarios();
            }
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

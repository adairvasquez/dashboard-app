// Lógica del dashboard: carga datos del usuario, métricas y gestión de usuarios.

// --- Iconos SVG de estado para la tabla de usuarios ---
const ICON_OK = `<span class="estado estado-ok" title="Activo"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-label="Activo"><polyline points="20 6 9 17 4 12"></polyline></svg></span>`;
const ICON_NO = `<span class="estado estado-no" title="Inactivo"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-label="Inactivo"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></span>`;

// --- Iconos SVG para el botón de tema (sol / luna) ---
const ICON_LUNA = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
const ICON_SOL = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

// --- Modo oscuro: aplicar tema guardado antes de pintar y preparar el toggle ---
inicializarTema();

let yo = null; // datos del usuario actual (roles y permisos)

document.getElementById("logoutBtn").addEventListener("click", cerrarSesion);
document.getElementById("btnPass").addEventListener("click", () => {
    window.location.href = "/cambiar-password.html";
});

// Convierte la respuesta de error del backend en un mensaje legible.
// FastAPI devuelve `detail` como texto (errores de negocio) o como lista de
// objetos (errores de validación 422). Esta función cubre ambos casos.
async function mensajeDeError(resp, porDefecto) {
    const data = await resp.json().catch(() => ({}));
    const detail = data.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
        return detail
            .map((e) => {
                const campo = Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : "";
                return campo ? `${campo}: ${e.msg}` : e.msg;
            })
            .join("\n");
    }
    return porDefecto;
}

// Arranque de la página
init();

async function init() {
    try {
        await cargarPerfil();
        if (yo.must_change_password) {
            window.location.href = "/cambiar-password.html";
            return;
        }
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

        // Bitácora de auditoría: solo con permiso auditoria:read
        if (yo.permissions.includes("auditoria:read")) {
            prepararAuditoria();
        }

        // Configuración de roles: visible si puede leer roles
        if (yo.permissions.includes("roles:read")) {
            prepararConfiguracion();
        }

        // Catálogo de productos: visible si puede leer productos
        if (yo.permissions.includes("productos:read")) {
            prepararProductos();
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
        { label: "Productos activos", valor: m.productos_activos },
        { label: "Stock bajo", valor: m.productos_stock_bajo },
        { label: "Hora del servidor", valor: data.hora_servidor },
    ];

    document.getElementById("metricas").innerHTML = tarjetas
        .map((t) => `<div class="card metrica"><span class="valor">${esc(t.valor)}</span><span class="label">${esc(t.label)}</span></div>`)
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
            const esYo = u.id === yo.id;
            const acciones = puedeEscribir && !esYo
                ? `<button class="btn-sec btn-mini" data-accion="reset-usuario" data-id="${u.id}">Resetear contraseña</button>
                   <button class="btn-danger" data-accion="borrar-usuario" data-id="${u.id}">Borrar</button>`
                : "";
            return `<tr>
                <td>${u.id}</td>
                <td>${esc(u.email)}</td>
                <td>${esc(u.full_name) || "-"}</td>
                <td>${esc(roles)}</td>
                <td>${u.is_active ? ICON_OK : ICON_NO}</td>
                <td>${acciones}</td>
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
            .map((r) => `<option value="${esc(r.name)}">${esc(r.name)}</option>`)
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

        const email = document.getElementById("nuEmail").value.trim();
        const rol = document.getElementById("nuRol").value;

        // Validaciones previas para evitar un 422/400 del backend.
        if (!email.includes("@")) {
            alert("Introduce un email válido (debe contener @).");
            return;
        }
        if (!rol) {
            alert("Selecciona un rol para el usuario.");
            return;
        }

        const payload = {
            email: email,
            full_name: document.getElementById("nuNombre").value,
            password: document.getElementById("nuPass").value,
            role_names: [rol],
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
            alert(await mensajeDeError(resp, "No se pudo crear el usuario"));
        }
    });
}

// ---------- Configuración · Apariencia ----------

// Combinaciones sugeridas (principal + secundario) para quien no quiere elegir colores a mano.
const PRESETS_MARCA = [
    { nombre: "Azul", accent: "#0284c7", accent2: "#16a34a" },
    { nombre: "Verde", accent: "#16a34a", accent2: "#0284c7" },
    { nombre: "Rosa", accent: "#db2777", accent2: "#7c3aed" },
    { nombre: "Naranja", accent: "#ea580c", accent2: "#0d9488" },
    { nombre: "Morado", accent: "#7c3aed", accent2: "#f59e0b" },
];

let aparienciaLista = false; // evita registrar los listeners más de una vez

function prepararApariencia() {
    if (aparienciaLista) return;
    aparienciaLista = true;

    const inNombre = document.getElementById("apNombre");
    const inAccent = document.getElementById("apAccent");
    const inAccent2 = document.getElementById("apAccent2");

    // Rellena los campos con la marca guardada (o los valores por defecto).
    const cargarCampos = () => {
        const m = { ...MARCA_DEFECTO, ...leerMarca() };
        inNombre.value = m.nombre || "";
        inAccent.value = HEX_COLOR.test(m.accent) ? m.accent : MARCA_DEFECTO.accent;
        inAccent2.value = HEX_COLOR.test(m.accent2) ? m.accent2 : MARCA_DEFECTO.accent2;
    };
    cargarCampos();

    const marcaDelFormulario = () => ({
        nombre: inNombre.value.trim(),
        accent: inAccent.value,
        accent2: inAccent2.value,
    });

    // Vista previa en vivo: se ve al instante, pero solo se conserva al pulsar Guardar.
    [inNombre, inAccent, inAccent2].forEach((el) =>
        el.addEventListener("input", () => aplicarMarca(marcaDelFormulario()))
    );

    // Botones de combinaciones sugeridas (se crean con DOM: la CSP bloquea style="" en el HTML).
    const contenedor = document.getElementById("apPresets");
    PRESETS_MARCA.forEach((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "preset";
        b.title = p.nombre;
        b.setAttribute("aria-label", `Combinación ${p.nombre}`);
        b.style.background = p.accent;
        b.style.borderColor = p.accent2;
        b.addEventListener("click", () => {
            inAccent.value = p.accent;
            inAccent2.value = p.accent2;
            aplicarMarca(marcaDelFormulario());
        });
        contenedor.appendChild(b);
    });

    document.getElementById("apGuardar").addEventListener("click", () => {
        guardarMarca(marcaDelFormulario());
        aplicarMarca();
        alert("Apariencia guardada en este navegador.");
    });

    document.getElementById("apRestablecer").addEventListener("click", () => {
        if (!confirm("¿Volver a los colores y nombre originales?")) return;
        restablecerMarca();
        // El nombre del HTML original no se puede "deshacer" sin recargar.
        window.location.reload();
    });
}

// ---------- Configuración · Roles ----------

function prepararConfiguracion() {
    const btnConfig = document.getElementById("btnConfig");
    const seccion = document.getElementById("seccionConfig");

    prepararApariencia();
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

let rolesCache = [];       // último listado de roles (para editar sin re-pedir)
let rolEnEdicion = null;   // id del rol que se está editando (null = creando)

async function cargarRoles() {
    const resp = await apiFetch("/roles");
    if (!resp.ok) return;
    const roles = await resp.json();
    rolesCache = roles;
    const puedeEscribir = yo.permissions.includes("roles:write");

    document.getElementById("tbodyRoles").innerHTML = roles
        .map((r) => {
            const permisos = r.permissions.map((p) => p.name).join(", ") || "-";
            const acciones = puedeEscribir
                ? `<button class="btn-sec btn-mini" data-accion="editar-rol" data-id="${r.id}">Editar</button>`
                : "";
            return `<tr>
                <td>${r.id}</td>
                <td>${esc(r.name)}</td>
                <td>${esc(r.description) || "-"}</td>
                <td>${esc(permisos)}</td>
                <td>${acciones}</td>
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
                                `<label class="perm-item"><input type="checkbox" value="${esc(p.name)}"> ${esc(p.name)}</label>`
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

    // "Nuevo rol": abre el formulario en modo CREAR (limpio).
    btnNuevo.addEventListener("click", () => {
        abrirFormRolParaCrear();
        form.classList.remove("oculto");
    });
    document.getElementById("cancelarRol").addEventListener("click", () => {
        form.classList.add("oculto");
        abrirFormRolParaCrear(); // deja el form limpio para la próxima vez
    });

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const permisosSeleccionados = Array.from(
            document.querySelectorAll("#nrPermisos input:checked")
        ).map((chk) => chk.value);

        let resp;
        if (rolEnEdicion === null) {
            // --- CREAR ---
            const payload = {
                name: document.getElementById("nrNombre").value,
                description: document.getElementById("nrDesc").value,
                permission_names: permisosSeleccionados,
            };
            resp = await apiFetch("/roles", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
        } else {
            // --- EDITAR --- (el nombre no se cambia en el backend)
            const payload = {
                description: document.getElementById("nrDesc").value,
                permission_names: permisosSeleccionados,
            };
            resp = await apiFetch(`/roles/${rolEnEdicion}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
        }

        if (resp.ok) {
            form.classList.add("oculto");
            abrirFormRolParaCrear(); // resetea estado y campos
            await cargarRoles();
            await cargarResumen();
            // Si el formulario de usuarios está activo, refrescar su selector
            if (yo.permissions.includes("users:write")) {
                await cargarRolesEnSelect();
            }
        } else {
            alert(await mensajeDeError(resp, "No se pudo guardar el rol"));
        }
    });
}

// Deja el formulario de rol en modo CREAR: limpia campos, desmarca permisos,
// habilita el nombre y repone los textos del botón/título.
function abrirFormRolParaCrear() {
    rolEnEdicion = null;
    document.getElementById("formRol").reset();
    document
        .querySelectorAll("#nrPermisos input:checked")
        .forEach((chk) => (chk.checked = false));
    const nombre = document.getElementById("nrNombre");
    nombre.disabled = false;
    nombre.placeholder = "nombre del rol";
    const btnSubmit = document.querySelector("#formRol button[type=submit]");
    if (btnSubmit) btnSubmit.textContent = "Crear rol";
}

// Expuesta en window: se llama desde el botón "Editar" de cada fila.
function editarRol(id) {
    const rol = rolesCache.find((r) => r.id === id);
    if (!rol) return;

    rolEnEdicion = id;
    const form = document.getElementById("formRol");
    form.classList.remove("oculto");

    // El nombre no es editable (los usuarios se asocian por nombre): lo mostramos
    // pero deshabilitado.
    const nombre = document.getElementById("nrNombre");
    nombre.value = rol.name;
    nombre.disabled = true;

    document.getElementById("nrDesc").value = rol.description || "";

    // Marcar los permisos que ya tiene el rol.
    const asignados = new Set(rol.permissions.map((p) => p.name));
    document.querySelectorAll("#nrPermisos input").forEach((chk) => {
        chk.checked = asignados.has(chk.value);
    });

    const btnSubmit = document.querySelector("#formRol button[type=submit]");
    if (btnSubmit) btnSubmit.textContent = "Guardar cambios";

    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function borrarUsuario(id) {
    if (!confirm(`¿Borrar el usuario ${id}?`)) return;
    const resp = await apiFetch(`/users/${id}`, { method: "DELETE" });
    if (resp.ok) {
        await cargarUsuarios();
        await cargarResumen();
    } else {
        alert(await mensajeDeError(resp, "No se pudo borrar"));
    }
}

// El admin genera una contraseña temporal para otro usuario (se muestra una vez).
async function resetearUsuario(id) {
    if (!confirm("¿Generar una contraseña temporal para este usuario? Se cerrarán sus sesiones abiertas.")) return;
    const resp = await apiFetch(`/users/${id}/reset-password`, { method: "POST" });
    if (resp.ok) {
        const data = await resp.json();
        prompt("Contraseña temporal (cópiala y entrégala; no se vuelve a mostrar):", data.password_temporal);
    } else {
        alert(await mensajeDeError(resp, "No se pudo resetear la contraseña"));
    }
}

// Delegación de eventos: un solo listener para los botones generados con innerHTML
// (evita onclick en línea, que la política CSP bloquea).
document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-accion]");
    if (!el) return;
    const id = Number(el.dataset.id);
    if (el.dataset.accion === "borrar-usuario") borrarUsuario(id);
    else if (el.dataset.accion === "reset-usuario") resetearUsuario(id);
    else if (el.dataset.accion === "editar-rol") editarRol(id);
    else if (el.dataset.accion === "editar-producto") editarProducto(id);
    else if (el.dataset.accion === "baja-producto") alternarProducto(id);
});

// ---------- Productos ----------
let productosCache = [];        // último listado (para editar sin re-pedir)
let productoEnEdicion = null;   // id en edición (null = creando)
let productosListos = false;    // evita registrar listeners dos veces

function prepararProductos() {
    const btn = document.getElementById("btnProductos");
    const seccion = document.getElementById("seccionProductos");
    btn.classList.remove("oculto");

    btn.addEventListener("click", async () => {
        if (!seccion.classList.contains("oculto")) {
            seccion.classList.add("oculto");
            return;
        }
        seccion.classList.remove("oculto");
        await cargarProductos();
        seccion.scrollIntoView({ behavior: "smooth" });
    });

    if (productosListos) return;
    productosListos = true;

    document.getElementById("buscarProducto").addEventListener("input", cargarProductos);
    document.getElementById("soloStockBajo").addEventListener("change", cargarProductos);

    if (!yo.permissions.includes("productos:write")) return;

    const form = document.getElementById("formProducto");
    const btnNuevo = document.getElementById("btnNuevoProducto");
    btnNuevo.classList.remove("oculto");
    btnNuevo.addEventListener("click", () => {
        resetFormProducto();
        form.classList.remove("oculto");
    });
    document.getElementById("cancelarProducto").addEventListener("click", () => {
        form.classList.add("oculto");
        resetFormProducto();
    });

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const num = (id) => Number(document.getElementById(id).value || 0);
        const payload = {
            nombre: document.getElementById("prNombre").value.trim(),
            categoria: document.getElementById("prCategoria").value.trim(),
            precio_compra: num("prCompra"),
            precio_venta: num("prVenta"),
            stock: num("prStock"),
            stock_minimo: num("prMinimo"),
        };

        let resp;
        if (productoEnEdicion === null) {
            payload.codigo = document.getElementById("prCodigo").value.trim();
            resp = await apiFetch("/productos", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
        } else {
            resp = await apiFetch(`/productos/${productoEnEdicion}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
        }

        if (resp.ok) {
            form.classList.add("oculto");
            resetFormProducto();
            await cargarProductos();
            await cargarResumen();
        } else {
            alert(await mensajeDeError(resp, "No se pudo guardar el producto"));
        }
    });
}

function resetFormProducto() {
    productoEnEdicion = null;
    document.getElementById("formProducto").reset();
    document.getElementById("prCodigo").disabled = false; // el código solo se fija al crear
    document.querySelector("#formProducto button[type=submit]").textContent = "Crear producto";
}

async function cargarProductos() {
    const q = document.getElementById("buscarProducto").value.trim();
    const bajo = document.getElementById("soloStockBajo").checked;
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (bajo) params.set("solo_stock_bajo", "true");

    const resp = await apiFetch(`/productos?${params.toString()}`);
    if (!resp.ok) return;
    productosCache = await resp.json();
    const puedeEscribir = yo.permissions.includes("productos:write");
    const money = (n) => Number(n).toFixed(2);

    document.getElementById("tbodyProductos").innerHTML = productosCache
        .map((p) => {
            const acciones = puedeEscribir
                ? `<button class="btn-sec btn-mini" data-accion="editar-producto" data-id="${p.id}">Editar</button>
                   <button class="btn-sec btn-mini" data-accion="baja-producto" data-id="${p.id}">${p.is_active ? "Dar de baja" : "Reactivar"}</button>`
                : "";
            // Stock bajo: se marca en el texto (no solo con color) para ser accesible.
            const stock = p.stock_bajo ? `${p.stock} ⚠ bajo` : p.stock;
            return `<tr>
                <td>${esc(p.codigo)}</td>
                <td>${esc(p.nombre)}</td>
                <td>${esc(p.categoria) || "-"}</td>
                <td>${money(p.precio_compra)}</td>
                <td>${money(p.precio_venta)}</td>
                <td>${esc(stock)}</td>
                <td>${p.stock_minimo}</td>
                <td>${p.is_active ? ICON_OK : ICON_NO}</td>
                <td>${acciones}</td>
            </tr>`;
        })
        .join("");
}

function editarProducto(id) {
    const p = productosCache.find((x) => x.id === id);
    if (!p) return;
    productoEnEdicion = id;

    const form = document.getElementById("formProducto");
    form.classList.remove("oculto");
    const codigo = document.getElementById("prCodigo");
    codigo.value = p.codigo;
    codigo.disabled = true; // el código no se edita
    document.getElementById("prNombre").value = p.nombre;
    document.getElementById("prCategoria").value = p.categoria || "";
    document.getElementById("prCompra").value = p.precio_compra;
    document.getElementById("prVenta").value = p.precio_venta;
    document.getElementById("prStock").value = p.stock;
    document.getElementById("prMinimo").value = p.stock_minimo;
    form.querySelector("button[type=submit]").textContent = "Guardar cambios";
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function alternarProducto(id) {
    const p = productosCache.find((x) => x.id === id);
    if (!p) return;
    const resp = await apiFetch(`/productos/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !p.is_active }),
    });
    if (resp.ok) {
        await cargarProductos();
        await cargarResumen();
    } else {
        alert(await mensajeDeError(resp, "No se pudo cambiar el estado"));
    }
}

// ---------- Auditoría ----------
function prepararAuditoria() {
    const btn = document.getElementById("btnAuditoria");
    const seccion = document.getElementById("seccionAuditoria");
    btn.classList.remove("oculto");
    btn.addEventListener("click", async () => {
        if (!seccion.classList.contains("oculto")) {
            seccion.classList.add("oculto");
            return;
        }
        seccion.classList.remove("oculto");
        await cargarAuditoria();
        seccion.scrollIntoView({ behavior: "smooth" });
    });
    document.getElementById("soloFallidos").addEventListener("change", cargarAuditoria);
}

async function cargarAuditoria() {
    const soloFallidos = document.getElementById("soloFallidos").checked;
    const resp = await apiFetch(`/audit?limit=100${soloFallidos ? "&only_failed=true" : ""}`);
    if (!resp.ok) return;
    const eventos = await resp.json();
    document.getElementById("tbodyAuditoria").innerHTML = eventos
        .map(
            (ev) => `<tr>
                <td>${esc(ev.created_at.replace("T", " ").slice(0, 19))} UTC</td>
                <td>${esc(ev.action)}</td>
                <td>${ev.success ? ICON_OK : ICON_NO}</td>
                <td>${esc(ev.email)}</td>
                <td>${esc(ev.ip)}</td>
                <td>${esc(ev.detail)}</td>
            </tr>`
        )
        .join("");
}

// ---------- Modo oscuro ----------
// La aplicación del tema vive en auth.js (aplicarTemaGuardado), compartida con el login.
// Aquí añadimos el botón-toggle propio del dashboard.
// (Los iconos ICON_SOL / ICON_LUNA se declaran al inicio del archivo.)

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

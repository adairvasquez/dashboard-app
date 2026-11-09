// Helpers de autenticación compartidos por todas las páginas.
//
// La sesión vive en una cookie HttpOnly que pone el servidor: el JavaScript NO
// puede leerla ni guardarla (por eso ya no hay token en localStorage). El
// navegador la envía solo en cada petición al mismo origen.

// Cierra la sesión en el servidor (revoca la cookie) y vuelve al login.
async function cerrarSesion() {
    try {
        await fetch("/api/auth/logout", {
            method: "POST",
            headers: { "X-Requested-With": "fetch" },
        });
    } catch (e) {
        // Aunque falle la red, igualmente mandamos al login.
    }
    irAlLogin();
}

function irAlLogin() {
    // Evita bucles de redirección: solo navega si no estamos ya en el login.
    if (!window.location.pathname.endsWith("/login.html")) {
        window.location.href = "/login.html";
    }
}

// fetch que añade la cabecera anti-CSRF que exige el backend en las peticiones
// que modifican datos. Si el backend responde 401 (sesión vencida o inválida),
// redirige al login. Si pide cambio de contraseña, lleva a esa página.
async function apiFetch(ruta, opciones = {}) {
    const headers = { "X-Requested-With": "fetch", ...(opciones.headers || {}) };
    const resp = await fetch("/api" + ruta, { ...opciones, headers });
    if (resp.status === 401) {
        irAlLogin();
        throw new Error("Sesión expirada");
    }
    if (resp.status === 403) {
        const data = await resp.clone().json().catch(() => ({}));
        if (typeof data.detail === "string" && data.detail.includes("cambiar tu contraseña")) {
            window.location.href = "/cambiar-password.html";
            throw new Error("Cambio de contraseña pendiente");
        }
    }
    return resp;
}

// Escapa texto antes de meterlo en innerHTML (evita XSS con datos de usuarios).
function esc(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, (c) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
}

// --- Marca del negocio (nombre + colores), compartida por todas las páginas ---
// Se guarda en localStorage: es por navegador/equipo (uso local). El CSS ya usa
// variables (--accent, --accent-2); aquí solo escribimos las variables --marca*
// y style.css las toma con un valor por defecto si no hay marca guardada.
const MARCA_KEY = "dash_marca";
const MARCA_DEFECTO = { nombre: "", accent: "#0284c7", accent2: "#16a34a" };
const HEX_COLOR = /^#[0-9a-f]{6}$/i; // solo aceptamos #rrggbb (evita valores raros en el CSS)

function leerMarca() {
    try {
        const m = JSON.parse(localStorage.getItem(MARCA_KEY));
        return m && typeof m === "object" ? m : {};
    } catch (e) {
        return {};
    }
}

function guardarMarca(marca) {
    localStorage.setItem(MARCA_KEY, JSON.stringify(marca));
}

function restablecerMarca() {
    localStorage.removeItem(MARCA_KEY);
}

function _hexARgb(hex) {
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function _rgbAHex(rgb) {
    return "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

// Mezcla el color con blanco (en modo oscuro los acentos van más claros para contrastar).
function _aclarar(hex, factor = 0.35) {
    return _rgbAHex(_hexARgb(hex).map((v) => v + (255 - v) * factor));
}

// Elige texto negro o blanco según la luminosidad del fondo (contraste legible).
function _textoSobre(hex) {
    const [r, g, b] = _hexARgb(hex).map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    const luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminancia > 0.179 ? "#111827" : "#ffffff";
}

// Escribe (o borra) las variables CSS de un color: --<base>, -on, -dark, -dark-on.
function _aplicarColor(base, hex) {
    const estilo = document.documentElement.style;
    const sufijos = ["", "-on", "-dark", "-dark-on"];
    if (!HEX_COLOR.test(hex || "")) {
        sufijos.forEach((s) => estilo.removeProperty(`--${base}${s}`));
        return;
    }
    const claro = _aclarar(hex);
    estilo.setProperty(`--${base}`, hex);
    estilo.setProperty(`--${base}-on`, _textoSobre(hex));
    estilo.setProperty(`--${base}-dark`, claro);
    estilo.setProperty(`--${base}-dark-on`, _textoSobre(claro));
}

// Aplica la marca (por defecto, la guardada). También sirve para la vista previa.
function aplicarMarca(marca = leerMarca()) {
    _aplicarColor("marca", marca.accent);
    _aplicarColor("marca-2", marca.accent2);
    const nombre = typeof marca.nombre === "string" ? marca.nombre.trim().slice(0, 40) : "";
    if (nombre) {
        document
            .querySelectorAll("[data-marca-nombre]")
            .forEach((el) => (el.textContent = nombre));
    }
}

// --- Tema (claro/oscuro) compartido por todas las páginas ---
const TEMA_KEY = "dash_tema";

// Aplica el tema guardado (o el del sistema) poniendo data-theme en <html>.
// Se usa en el login (solo aplica) y en el dashboard (que además tiene toggle).
// También aplica la marca, así todas las páginas la reciben sin tocar más código.
function aplicarTemaGuardado() {
    aplicarMarca();
    const guardado = localStorage.getItem(TEMA_KEY);
    let tema = guardado;
    if (tema !== "dark" && tema !== "light") {
        const prefiereOscuro =
            window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        tema = prefiereOscuro ? "dark" : "light";
    }
    if (tema === "dark") {
        document.documentElement.setAttribute("data-theme", "dark");
    } else {
        document.documentElement.removeAttribute("data-theme");
    }
    return tema;
}

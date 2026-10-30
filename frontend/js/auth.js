// Helpers de autenticación compartidos por todas las páginas.

const TOKEN_KEY = "dash_token";

function guardarToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
}

function obtenerToken() {
    return localStorage.getItem(TOKEN_KEY);
}

function cerrarSesion() {
    localStorage.removeItem(TOKEN_KEY);
    // Evita bucles de redirección: solo navega si no estamos ya en el login.
    if (!window.location.pathname.endsWith("/login.html")) {
        window.location.href = "/login.html";
    }
}

// fetch que añade automáticamente el header Authorization con el JWT.
// Si el backend responde 401 (token inválido/expirado), cierra la sesión y
// redirige al login una sola vez.
async function apiFetch(ruta, opciones = {}) {
    const headers = opciones.headers || {};
    const token = obtenerToken();
    if (token) {
        headers["Authorization"] = "Bearer " + token;
    }
    const resp = await fetch("/api" + ruta, { ...opciones, headers });
    if (resp.status === 401) {
        cerrarSesion();
        throw new Error("Sesión expirada");
    }
    return resp;
}

// Protege una página: si no hay token, manda al login.
function exigirSesion() {
    if (!obtenerToken()) {
        window.location.href = "/login.html";
    }
}

// --- Tema (claro/oscuro) compartido por todas las páginas ---
const TEMA_KEY = "dash_tema";

// Aplica el tema guardado (o el del sistema) poniendo data-theme en <html>.
// Se usa en el login (solo aplica) y en el dashboard (que además tiene toggle).
function aplicarTemaGuardado() {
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

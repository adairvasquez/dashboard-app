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
    window.location.href = "/login.html";
}

// fetch que añade automáticamente el header Authorization con el JWT.
// Si el backend responde 401 (token inválido/expirado), redirige al login.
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

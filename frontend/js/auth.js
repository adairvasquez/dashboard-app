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

// --- Tema navideño (activo por defecto, con botón para desactivarlo) ---
// Compartido por login y dashboard. La preferencia se guarda en localStorage:
// "off" = desactivado; cualquier otro valor (o vacío) = activado.
const NAVIDAD_KEY = "dash_navidad";
const NAVIDAD_COPOS = 30;

function navidadActiva() {
    return localStorage.getItem(NAVIDAD_KEY) !== "off";
}

// Crea (una sola vez) el contenedor de copos de nieve.
function crearNieve() {
    if (document.getElementById("nieve")) return;
    const cont = document.createElement("div");
    cont.id = "nieve";
    cont.setAttribute("aria-hidden", "true");
    for (let i = 0; i < NAVIDAD_COPOS; i++) {
        const copo = document.createElement("span");
        copo.className = "copo";
        copo.textContent = "❄";
        copo.style.left = Math.random() * 100 + "vw";
        copo.style.fontSize = 10 + Math.random() * 14 + "px";
        copo.style.animationDuration = 8 + Math.random() * 10 + "s";
        copo.style.animationDelay = -Math.random() * 15 + "s";
        copo.style.opacity = (0.4 + Math.random() * 0.5).toFixed(2);
        cont.appendChild(copo);
    }
    document.body.appendChild(cont);
}

// Aplica o quita el tema según el estado y actualiza el botón flotante.
function aplicarNavidad(activa) {
    document.body.classList.toggle("tema-navidad", activa);
    const btn = document.getElementById("btnNavidad");
    if (btn) {
        btn.setAttribute("aria-pressed", String(activa));
        btn.title = activa ? "Desactivar decoración navideña" : "Activar decoración navideña";
        btn.textContent = activa ? "🎄" : "🚫";
    }
}

// Crea el botón flotante y aplica la preferencia guardada.
function inicializarNavidad() {
    crearNieve();
    const btn = document.createElement("button");
    btn.id = "btnNavidad";
    btn.type = "button";
    btn.className = "btn-navidad";
    btn.setAttribute("aria-label", "Alternar decoración navideña");
    btn.addEventListener("click", () => {
        const nueva = !document.body.classList.contains("tema-navidad");
        localStorage.setItem(NAVIDAD_KEY, nueva ? "on" : "off");
        aplicarNavidad(nueva);
    });
    document.body.appendChild(btn);
    aplicarNavidad(navidadActiva());
}

// Los scripts van al final del <body>, así que el DOM ya existe.
inicializarNavidad();

// Lógica de la página de login.

// Aplica el tema (claro/oscuro) que el usuario haya elegido o el del sistema.
aplicarTemaGuardado(); // definida en auth.js

// Iconos SVG para el botón mostrar/ocultar contraseña.
const EYE_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const EYE_OFF_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

// Mostrar / ocultar contraseña
document.getElementById("togglePass").addEventListener("click", () => {
    const passInput = document.getElementById("password");
    const toggleBtn = document.getElementById("togglePass");
    const visible = passInput.type === "text";
    passInput.type = visible ? "password" : "text";
    toggleBtn.innerHTML = visible ? EYE_ICON : EYE_OFF_ICON;
    toggleBtn.setAttribute(
        "aria-label",
        visible ? "Mostrar contraseña" : "Ocultar contraseña"
    );
});

document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("error");
    const submitBtn = document.getElementById("submitBtn");
    errorEl.textContent = "";

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    // El backend usa OAuth2PasswordRequestForm: espera 'username' y 'password'
    // en formato form-urlencoded (no JSON).
    const body = new URLSearchParams();
    body.append("username", email);
    body.append("password", password);

    // Feedback visual: bloquear el botón mientras se procesa la petición.
    submitBtn.disabled = true;
    submitBtn.textContent = "Entrando…";

    try {
        const resp = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: body.toString(),
        });

        if (!resp.ok) {
            const data = await resp.json().catch(() => ({}));
            errorEl.textContent = data.detail || "No se pudo iniciar sesión";
            submitBtn.disabled = false;
            submitBtn.textContent = "Entrar";
            return;
        }

        const data = await resp.json();
        guardarToken(data.access_token);
        window.location.href = "/dashboard.html";
    } catch (err) {
        errorEl.textContent = "Error de conexión con el servidor";
        submitBtn.disabled = false;
        submitBtn.textContent = "Entrar";
    }
});

// ----- Recuperación de contraseña -----

const linkOlvido = document.getElementById("linkOlvido");
const linkVolver = document.getElementById("linkVolver");
const panelReset = document.getElementById("panelReset");
const formForgot = document.getElementById("formForgot");
const formReset = document.getElementById("formReset");
const msgReset = document.getElementById("msgReset");
const loginForm = document.getElementById("loginForm");

// Mostrar el panel de recuperación y ocultar el login normal.
linkOlvido.addEventListener("click", (e) => {
    e.preventDefault();
    loginForm.classList.add("oculto");
    panelReset.classList.remove("oculto");
    msgReset.textContent = "";
});

// Volver al login normal.
linkVolver.addEventListener("click", (e) => {
    e.preventDefault();
    panelReset.classList.add("oculto");
    formReset.classList.add("oculto");
    formForgot.classList.remove("oculto");
    loginForm.classList.remove("oculto");
    msgReset.textContent = "";
});

// Paso 1: pedir las instrucciones (genera el token en el backend).
formForgot.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("emailForgot").value;
    msgReset.textContent = "Enviando…";
    try {
        const resp = await fetch("/api/auth/forgot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
        });
        const data = await resp.json().catch(() => ({}));
        // Siempre mostramos el mismo mensaje (no revelamos si el email existe).
        msgReset.textContent =
            data.mensaje || "Si el email existe, se enviaron instrucciones.";
        // Pasamos al paso 2 para pegar el token.
        formForgot.classList.add("oculto");
        formReset.classList.remove("oculto");
    } catch (err) {
        msgReset.textContent = "Error de conexión con el servidor";
    }
});

// Paso 2: confirmar el cambio con el token + nueva contraseña.
formReset.addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = document.getElementById("tokenReset").value;
    const nueva_password = document.getElementById("passReset").value;
    msgReset.textContent = "Cambiando…";
    try {
        const resp = await fetch("/api/auth/reset", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, nueva_password }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
            // mensajeDeError no existe en login; mostramos el detail directo.
            msgReset.textContent =
                (data.detail && typeof data.detail === "string"
                    ? data.detail
                    : "No se pudo cambiar la contraseña");
            return;
        }
        msgReset.textContent = data.mensaje || "Contraseña actualizada.";
        // Tras el éxito, volvemos al login para que entre con la nueva pass.
        formReset.classList.add("oculto");
        setTimeout(() => linkVolver.click(), 1500);
    } catch (err) {
        msgReset.textContent = "Error de conexión con el servidor";
    }
});

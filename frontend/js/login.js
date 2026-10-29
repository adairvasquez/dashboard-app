// Lógica de la página de login.

document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("error");
    errorEl.textContent = "";

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    // El backend usa OAuth2PasswordRequestForm: espera 'username' y 'password'
    // en formato form-urlencoded (no JSON).
    const body = new URLSearchParams();
    body.append("username", email);
    body.append("password", password);

    try {
        const resp = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: body.toString(),
        });

        if (!resp.ok) {
            const data = await resp.json().catch(() => ({}));
            errorEl.textContent = data.detail || "No se pudo iniciar sesión";
            return;
        }

        const data = await resp.json();
        guardarToken(data.access_token);
        window.location.href = "/dashboard.html";
    } catch (err) {
        errorEl.textContent = "Error de conexión con el servidor";
    }
});

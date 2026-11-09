"""Servidor del frontend en Python puro (sin dependencias externas).

Hace DOS cosas:
  1. Sirve SOLO los archivos estáticos permitidos (login.html, dashboard.html,
     css/*.css, js/*.js).
  2. Actúa como PROXY: todo lo que empiece con /api/ lo reenvía al backend.

El navegador nunca toca el backend directamente: todo pasa por este proxy,
que llega al backend por la red interna de Docker. El proxy reenvía la cookie
de sesión (Cookie / Set-Cookie) y fija la IP real del cliente en
X-Forwarded-For (el backend la usa para auditoría y rate limiting).
"""
import http.server
import os
import urllib.error
import urllib.request
from urllib.parse import urlsplit

BACKEND_URL = os.environ.get("BACKEND_URL", "http://backend:8000")
PORT = int(os.environ.get("PORT", "80"))
# Solo true si este servidor está DETRÁS de otro proxy de confianza (p. ej. Caddy
# con HTTPS): entonces se toma la IP de X-Forwarded-For que ese proxy fija.
TRUST_FORWARDED = os.environ.get("TRUST_FORWARDED", "0") == "1"
# Activar solo cuando el sitio se sirve por HTTPS.
HSTS = os.environ.get("HSTS", "0") == "1"

PAGINAS = {"/login.html", "/dashboard.html", "/cambiar-password.html"}

CABECERAS_SEGURIDAD = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy": (
        "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; "
        "base-uri 'self'; form-action 'self'"
    ),
}

# Cabeceras de la respuesta del backend que sí reenviamos al navegador.
RESPUESTA_REENVIAR = ("Content-Type", "Retry-After", "Cache-Control")

print(f"Frontend arrancando. Proxy /api/ -> {BACKEND_URL}")


class Handler(http.server.SimpleHTTPRequestHandler):
    # ---------- estáticos ----------
    def _ruta(self):
        return urlsplit(self.path).path

    def _estatico_permitido(self):
        ruta = self._ruta()
        if ruta == "/":
            self.path = "/login.html"
            return True
        if ruta in PAGINAS:
            return True
        if ruta.startswith("/css/") and ruta.endswith(".css"):
            return True
        if ruta.startswith("/js/") and ruta.endswith(".js"):
            return True
        return False

    def end_headers(self):
        for k, v in CABECERAS_SEGURIDAD.items():
            self.send_header(k, v)
        if HSTS:
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        # Los estáticos se revalidan siempre (cambian con cada despliegue).
        # La API ya trae su propio Cache-Control: no-store desde el backend.
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        if self._ruta().startswith("/api/"):
            self.proxy("GET")
        elif self._estatico_permitido():
            super().do_GET()
        else:
            self.send_error(404, "No encontrado")

    def do_HEAD(self):
        if self._estatico_permitido():
            super().do_HEAD()
        else:
            self.send_error(404, "No encontrado")

    # ---------- proxy ----------
    def _metodo_api(self, metodo):
        if self._ruta().startswith("/api/"):
            self.proxy(metodo)
        else:
            self.send_error(404, "No encontrado")

    def do_POST(self):
        self._metodo_api("POST")

    def do_PUT(self):
        self._metodo_api("PUT")

    def do_DELETE(self):
        self._metodo_api("DELETE")

    def _ip_cliente(self):
        if TRUST_FORWARDED:
            xff = self.headers.get("X-Forwarded-For", "")
            if xff:
                return xff.split(",")[0].strip()
        return self.client_address[0]

    def proxy(self, metodo):
        """Reenvía la petición al backend quitando el prefijo /api."""
        ruta_backend = self.path[len("/api"):]
        url = BACKEND_URL + ruta_backend

        longitud = int(self.headers.get("Content-Length", 0) or 0)
        if longitud > 1_000_000:
            self.send_error(413, "Cuerpo demasiado grande")
            return
        cuerpo = self.rfile.read(longitud) if longitud > 0 else None

        req = urllib.request.Request(url, data=cuerpo, method=metodo)
        for nombre in ("Content-Type", "Cookie", "X-Requested-With", "User-Agent"):
            if self.headers.get(nombre):
                req.add_header(nombre, self.headers[nombre])
        # SOBRESCRIBIMOS (no añadimos): el cliente no puede falsear su IP.
        req.add_header("X-Forwarded-For", self._ip_cliente())

        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                self._responder(resp.status, resp.headers, resp.read())
        except urllib.error.HTTPError as e:
            # El backend respondió con error (401, 403, 422, 429...): lo reenviamos tal cual.
            self._responder(e.code, e.headers, e.read())
        except Exception as e:
            self.send_response(502)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(f"Error de proxy: {e}".encode())

    def _responder(self, codigo, cabeceras, cuerpo):
        self.send_response(codigo)
        for nombre in RESPUESTA_REENVIAR:
            valor = cabeceras.get(nombre)
            if valor:
                self.send_header(nombre, valor)
        # Puede haber varias cookies: get_all las devuelve todas.
        for cookie in cabeceras.get_all("Set-Cookie") or []:
            self.send_header("Set-Cookie", cookie)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)


if __name__ == "__main__":
    # ThreadingHTTPServer: una petición lenta no bloquea a las demás.
    with http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler) as httpd:
        print(f"Sirviendo en el puerto {PORT}")
        httpd.serve_forever()

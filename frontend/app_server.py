"""Servidor del frontend en Python puro (sin dependencias externas).

Hace DOS cosas:
  1. Sirve los archivos estáticos (login.html, dashboard.html, css/, js/).
  2. Actúa como PROXY: todo lo que empiece con /api/ lo reenvía al backend.

El navegador nunca toca el backend directamente: todo pasa por este proxy,
que llega al backend por la red interna de Docker.
"""
import os
import http.server
import socketserver
import urllib.request
import urllib.error

BACKEND_URL = os.environ.get("BACKEND_URL", "http://backend:8000")
PORT = 80

print(f"Frontend arrancando. Proxy /api/ -> {BACKEND_URL}")


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/api/"):
            self.proxy("GET")
        elif self.path == "/":
            # La raíz muestra el login
            self.path = "/login.html"
            super().do_GET()
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            self.proxy("POST")
        else:
            self.send_error(404, "No encontrado")

    def do_PUT(self):
        if self.path.startswith("/api/"):
            self.proxy("PUT")
        else:
            self.send_error(404, "No encontrado")

    def do_DELETE(self):
        if self.path.startswith("/api/"):
            self.proxy("DELETE")
        else:
            self.send_error(404, "No encontrado")

    def proxy(self, metodo):
        """Reenvía la petición al backend quitando el prefijo /api."""
        ruta_backend = self.path[len("/api"):]
        url = BACKEND_URL + ruta_backend

        longitud = int(self.headers.get("Content-Length", 0))
        cuerpo = self.rfile.read(longitud) if longitud > 0 else None

        req = urllib.request.Request(url, data=cuerpo, method=metodo)

        # Reenviamos cabeceras relevantes (Content-Type y Authorization para el JWT)
        if self.headers.get("Content-Type"):
            req.add_header("Content-Type", self.headers["Content-Type"])
        if self.headers.get("Authorization"):
            req.add_header("Authorization", self.headers["Authorization"])

        try:
            with urllib.request.urlopen(req) as resp:
                self.send_response(resp.status)
                self.send_header("Content-Type", resp.headers.get("Content-Type", "application/json"))
                self.end_headers()
                self.wfile.write(resp.read())
        except urllib.error.HTTPError as e:
            # El backend respondió con error (401, 403, 422...): lo reenviamos tal cual.
            self.send_response(e.code)
            self.send_header("Content-Type", e.headers.get("Content-Type", "application/json"))
            self.end_headers()
            self.wfile.write(e.read())
        except Exception as e:
            # El backend no respondió (caído o inalcanzable).
            self.send_response(502)
            self.send_header("Content-Type", "text/plain")
            self.end_headers()
            self.wfile.write(f"Error de proxy: {e}".encode())


with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
    print(f"Sirviendo en el puerto {PORT}")
    httpd.serve_forever()

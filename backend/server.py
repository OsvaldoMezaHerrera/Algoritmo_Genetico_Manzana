#!/usr/bin/env python3
"""
Servidor HTTP ligero multihilo en Python 3 para el motor algorítmico de optimización evolutiva.
Construido únicamente con la librería estándar (`http.server`, `json`, `signal`, `sys`, `pathlib`).

Rutas expuestas en http://127.0.0.1:8000:
  - GET  /api/health    -> { "status": "ok", "engine": "Python 3" }
  - POST /api/run       -> Ejecuta una corrida aislada { algorithmId, config, seed }
  - POST /api/benchmark -> Ejecuta las 3 verificaciones unitarias y las 270 corridas experimentales
"""

from __future__ import annotations

import json
import os
import signal
import sys
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

# Asegura que el directorio raíz del proyecto esté en sys.path al invocar `python3 backend/server.py`
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.engine import (  # noqa: E402
    run_algorithm,
    run_full_benchmark,
    run_verification_tests,
)

DEFAULT_HOST = os.environ.get("AG_BACKEND_HOST", "127.0.0.1")
DEFAULT_PORT = int(os.environ.get("AG_BACKEND_PORT", "8000"))
MAX_BODY_BYTES = 1024 * 1024  # 1 MiB


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    """ThreadingHTTPServer con reutilización inmediata de puerto y cierre limpio de hilos."""

    allow_reuse_address = True
    daemon_threads = True


class EngineAPIHandler(BaseHTTPRequestHandler):
    """Manejador HTTP JSON con cabeceras CORS habilitadas."""

    server_version = "AGPythonEngine/1.0"

    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept")

    def _send_json(self, status_code: int, payload: dict[str, Any]) -> None:
        raw_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw_bytes)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw_bytes)

    def _read_json_body(self) -> dict[str, Any]:
        content_length_raw = self.headers.get("Content-Length", "0")
        try:
            content_length = int(content_length_raw)
        except ValueError as exc:
            raise ValueError("Cabecera Content-Length inválida.") from exc

        if content_length < 0 or content_length > MAX_BODY_BYTES:
            raise ValueError("Tamaño de cuerpo JSON fuera del límite permitido.")

        if content_length == 0:
            return {}

        raw_body = self.rfile.read(content_length)
        try:
            parsed = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError(f"Cuerpo JSON malformado: {exc}") from exc

        if not isinstance(parsed, dict):
            raise ValueError("El cuerpo de la petición debe ser un objeto JSON.")
        return parsed

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(HTTPStatus.NO_CONTENT)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        route = urlparse(self.path).path.rstrip("/") or "/"
        if route == "/api/health":
            self._send_json(
                HTTPStatus.OK,
                {
                    "status": "ok",
                    "engine": "Python 3",
                },
            )
            return

        self._send_json(
            HTTPStatus.NOT_FOUND,
            {"error": f"Ruta GET no encontrada: {route}"},
        )

    def do_POST(self) -> None:  # noqa: N802
        route = urlparse(self.path).path.rstrip("/") or "/"

        if route == "/api/run":
            try:
                body = self._read_json_body()
                algorithm_id = str(body.get("algorithmId", "AG-R"))
                config = body.get("config", 1)
                raw_seed = body.get("seed", 1)
                try:
                    seed = int(raw_seed)
                except (TypeError, ValueError) as exc:
                    raise ValueError(f"Semilla inválida: {raw_seed}") from exc
                seed = max(1, min(30, seed))

                result = run_algorithm(algorithm_id, config, seed)
                result["engine"] = "Python 3"
                self._send_json(HTTPStatus.OK, result)
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            except Exception as exc:  # pragma: no cover
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"error": f"Error interno en /api/run: {exc}"},
                )
            return

        if route == "/api/benchmark":
            try:
                # Consume cuerpo opcional si fue enviado por el cliente
                _ = self._read_json_body()
                verification = run_verification_tests()
                benchmark_data = run_full_benchmark()
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "engine": "Python 3",
                        "verification": verification,
                        "benchmarkData": benchmark_data,
                    },
                )
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            except Exception as exc:  # pragma: no cover
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"error": f"Error interno en /api/benchmark: {exc}"},
                )
            return

        self._send_json(
            HTTPStatus.NOT_FOUND,
            {"error": f"Ruta POST no encontrada: {route}"},
        )

    def log_message(self, fmt: str, *args: Any) -> None:
        # Registro conciso en consola sin saturar con sondeos repetitivos de /api/health
        if "/api/health" in self.path:
            return
        sys.stdout.write(f"[Python API] {self.address_string()} - {fmt % args}\n")
        sys.stdout.flush()


def main() -> None:
    httpd = ReusableThreadingHTTPServer((DEFAULT_HOST, DEFAULT_PORT), EngineAPIHandler)

    def _graceful_stop(signum: int, _frame: Any) -> None:
        # Cierra el socket de escucha para que serve_forever() retorne limpiamente
        sys.stdout.write(f"\n[Python API] Señal {signum} recibida. Cerrando servidor...\n")
        sys.stdout.flush()
        httpd.server_close()
        sys.exit(0)

    signal.signal(signal.SIGTERM, _graceful_stop)

    sys.stdout.write(
        f"[Python API] Motor algorítmico Python 3 escuchando en http://{DEFAULT_HOST}:{DEFAULT_PORT}\n"
    )
    sys.stdout.flush()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
        sys.stdout.write("[Python API] Servidor detenido limpiamente.\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()

# Tech Context

- **Entorno:** Fedora Linux 44, Python 3.14, Node.js v22, npm, Zsh.
- **Stack:** Motor algorítmico y servidor HTTP en Python 3 (librería estándar pura: `math`, `time`, `json`, `http.server`) + Interfaz en React + Vite + Tailwind CSS + Lucide React + HTML5 Canvas (con respaldo local transparente en JS).
- **PRNG con semilla (Obligatorio):** **Mulberry32** (aritmética modular de 32 bits sin signo `& 0xFFFFFFFF`) en `backend/engine/rng.py` (y respaldo espejo en `src/engine/rng.js`) + transformada de **Box-Muller** para mutación gaussiana `N(0, sigma)`. Prohibido usar generadores no deterministas dentro del motor.
- **Cronometría:** `time.perf_counter() * 1000` en Python 3 (y `performance.now()` en respaldo JS) para aislar estrictamente `t_alg` antes de `t_anim`.
- **Scripts:**
  - `npm run dev` — inicia simultáneamente `python3 backend/server.py` (`127.0.0.1:8000`) y `vite` (con proxy `/api -> http://127.0.0.1:8000`) mediante `scripts/devLauncher.mjs`, cerrando ambos limpiamente con `Ctrl+C`.
  - `npm run build` — compilación de producción con Vite.
  - `npm run benchmark` (o `python3 backend/run_benchmarks.py`) — ejecuta las 3 pruebas unitarias de verificación y las 270 corridas en Python 3, imprime Tablas III y IV en Markdown y exporta `docs/resultados_benchmark.json`.

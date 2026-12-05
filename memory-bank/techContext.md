# Tech Context

- **Entorno:** Fedora Linux 44, Node.js v22, npm, Zsh.
- **Stack:** React + Vite + Tailwind CSS + Lucide React + HTML5 Canvas (sin librerías pesadas innecesarias).
- **PRNG con semilla (Obligatorio):** Implementar **Mulberry32** en `src/engine/rng.js` + transformada de **Box-Muller** para mutación gaussiana `N(0, sigma)`. Prohibido usar `Math.random()` dentro del motor.
- **Cronometría:** `performance.now()` (disponible tanto en navegador como en Node.js v22).
- **Scripts:**
  - `npm run dev` — servidor de desarrollo.
  - `npm run build` — compilación de producción.
  - `npm run benchmark` — ejecuta `scripts/runBenchmarks.mjs` (270 corridas) e imprime Tablas III y IV en Markdown/CSV + verificación de tests unitarios.

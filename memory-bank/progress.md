# Progress
- [x] Estructura inicial, `.gitignore`, `AGENTS.md` y `memory-bank/`.
- [x] Módulo 1: Scaffold Vite/Tailwind + Motor Algorítmico (`src/engine/`) + Script `npm run benchmark` (270 corridas verificadas y exportadas a `docs/resultados_benchmark.json`).
- [x] Módulo 2: Interfaz Gráfica Interactiva con Canvas 2D desacoplado (`ControlsPanel`, `ScatterCanvas`, `MetricsPanel`, `App`) y controles paso a paso verificados con `npm run build`.
- [x] Módulo 3: Vista de Experimentos (270 corridas en navegador con Tablas III y IV y copiado Markdown/TSV) y exportación de gráficas IEEE en PNG (Figs. 3, 4 y 5) verificada con `npm run build` y `npm run benchmark`.
- [x] Correcciones de robustez en GUI: eliminación del bloqueo por `React.StrictMode` y manejo `try/catch/finally` en `BenchmarkView.jsx`, más validación estricta con acotamiento y avisos discretos de semilla `[1, 30]` y parámetros ajustables en `ControlsPanel.jsx`, `App.jsx` y `problem.js`.
- [x] Mejoras de presentación profesional para demostración en vivo: limpieza integral de rutas internas y etiquetas escolares ("Regla de Producto Real"), visor ampliado Lightbox al hacer clic en gráficas (`BenchmarkView.jsx`) y glosario técnico discreto mediante tooltips (`TermTooltip.jsx`), verificado con `npm run build` y `npm run benchmark`.

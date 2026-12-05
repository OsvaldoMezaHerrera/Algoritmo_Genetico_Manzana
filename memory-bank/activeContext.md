# Active Context
- **Módulo 1 completado y verificado:**
  - Configuración base React + Vite + Tailwind CSS + Lucide React creada manualmente e instalada (`npm install`, `npm run build` exitoso).
  - Motor algorítmico puro implementado en `src/engine/` sin dependencias de React, DOM ni Canvas, y con cero uso de `Math.random()`:
    - `src/engine/rng.js`: PRNG determinista Mulberry32 por semilla entera + generador gaussiano Box-Muller (`nextGaussian(mean, std)`).
    - `src/engine/problem.js`: Niveles 1, 2 y 3 exactos, normalización, calidad `Q(g)`, costo `C = 100 - Q`, violación normativa `V(g)`, aptitudes `f_E = Q - V` y `f_R` (`K0 = 100`, `lambda = 1.8`), clave discretizada `floor(tam)_floor(10*brix)_floor(def)` y `clamp`.
    - `src/engine/algorithms.js`: `runRandomSearch` (`BA`), `runStandardGA` (`AG-E`) y `runRestrictedGA` (`AG-R`) con selección por torneo `k=3`, cruce de 1 punto `p_c=0.85`, mutación gaussiana `p_m=0.15` (`sigma=10%` del rango) y elitismo factible de hasta `k_e=2` individuos distintos en `AG-R`, cronometrando `t_alg` de forma aislada con `performance.now()`.
    - `src/engine/benchmark.js` y `scripts/runBenchmarks.mjs`: 3 pruebas de verificación superadas (determinismo por semilla, límites de genes en 23,340 individuos + bordes, y caso manual Nivel 3 `g=[75, 11.5, 2]` con `Q=77.34`, `V=4`, `f_E=73.34`, `f_R=-51.46`) y ejecución reproducible de las 270 corridas exportadas a `docs/resultados_benchmark.json` y Tablas III/IV en Markdown.
- **Siguiente paso:** Implementar Módulo 2 (Interfaz Gráfica Interactiva con Canvas 2D desacoplado, controles de animación Ejecutar/Pausar/Paso a Paso/Reiniciar, inspección de genes por cursor/clic y separación estricta `t_alg` vs. `t_anim`).

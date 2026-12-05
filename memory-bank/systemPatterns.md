# System Patterns: Arquitectura Desacoplada

- `src/engine/rng.js`: Mulberry32 + Box-Muller.
- `src/engine/problem.js`: Constantes de niveles, normalización, cálculo de `Q`, `V`, `C`, `f_E`, `f_R`, clave hash y clamp.
- `src/engine/algorithms.js`: `runRandomSearch`, `runStandardGA`, `runRestrictedGA` con firma uniforme `(config, seed) => { best, bestFeasible, uniqueStates, tAlgMs, history, finalStats }`.
- `src/engine/benchmark.js`: Ejecutor de las 270 corridas y cálculo de media (μ) y desviación estándar muestral (σ).
- `scripts/runBenchmarks.mjs`: CLI en Node.js que importa `src/engine/` y exporta resultados a consola y `docs/resultados_benchmark.json`.
- `src/components/`: Interfaz React desacoplada (`ControlsPanel`, `MetricsPanel`, `ScatterCanvas`, `BenchmarkView`).

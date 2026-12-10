# System Patterns: Arquitectura Desacoplada (Motor Python 3 -> API HTTP -> GUI React)

- `backend/engine/rng.py`: Mulberry32 (`& 0xFFFFFFFF`) + Box-Muller con paridad exacta respecto al PRNG original.
- `backend/engine/problem.py`: `GENE_BOUNDS`, `LEVELS` (1, 2 y 3), `clamp`, `compute_quality`, `compute_cost`, `compute_violation_details`, `compute_fitness_standard`, `compute_fitness_restricted`, `get_discretized_key` y `evaluate_individual`.
- `backend/engine/algorithms.py`: `run_random_search` (`BA`), `run_standard_ga` (`AG-E`) y `run_restricted_ga` (`AG-R`) con elitismo factible (`k_e = 2`) y cronometría aislada con `time.perf_counter() * 1000`.
- `backend/engine/benchmark.py`: `run_verification_tests()` y `run_full_benchmark()` (270 corridas con semillas `1..30`, media `μ` y desviación estándar muestral `σ`).
- `backend/server.py`: `ThreadingHTTPServer` en `127.0.0.1:8000` con CORS habilitado (`GET /api/health`, `POST /api/run`, `POST /api/benchmark`).
- `backend/run_benchmarks.py`: CLI directo en Python 3 que exporta Tablas III y IV y `docs/resultados_benchmark.json`.
- `src/engine/`: Cliente `apiClient.js` hacia `/api/*` (proxificado por Vite) + motor espejo local en JS mantenido exclusivamente como respaldo cuando el servidor Python no responde.
- `src/components/`: Interfaz React intacta y desacoplada (`ControlsPanel`, `MetricsPanel`, `ScatterCanvas`, `BenchmarkView`, `TermTooltip`).

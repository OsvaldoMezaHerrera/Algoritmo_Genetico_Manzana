# Project Brief: Optimización con Restricciones en Selección de Manzana (AG-Restringido)

## 1. Modelo Matemático Exacto
- **Individuo (cromosoma):** vector continuo `g = [x_tam, x_brix, x_def]`
  - `x_tam` ∈ [20, 80] mm (diámetro/calibre)
  - `x_brix` ∈ [5, 16] °Brix (azúcares)
  - `x_def` ∈ [0, 30] % (superficie dañada/defecto)
- **Normalización:** `x_norm = (x - x_min) / (x_max - x_min)`
- **Calidad comercial Q(g) ∈ [0, 100]:**
  `Q = 100 * (0.35 * norm_tam + 0.45 * norm_brix + 0.20 * (1 - norm_def))`
- **Costo respecto al óptimo:** `C = 100 - Q`
- **Violación normativa acumulada V(g):**
  `V = max(0, tau_tam - x_tam) + 4 * max(0, tau_brix - x_brix) + 3 * max(0, x_def - tau_def)`
  - Un individuo es **factible** si y solo si `V === 0`.

## 2. Los 3 Algoritmos a Implementar (firma común)
1. **Búsqueda Aleatoria (`BA`):** genera `N * (T + 1)` muestras uniformes independientes; conserva el mejor factible (si existe).
2. **AG Estándar (`AG-E`):**
   - Aptitud: `f_E = Q - V` (penalización lineal).
   - Sin elitismo (inicia nueva generación vacía; archiva el mejor global solo para reporte).
3. **AG-Restringido (`AG-R`, Propuesta):**
   - Aptitud: si `V === 0`, `f_R = Q`; si `V > 0`, `f_R = Q - (100 + 1.8 * V^2)` (`K0 = 100`, `lambda = 1.8`). Toda solución inviable queda con `f_R < 0`.
   - **Elitismo factible:** conserva hasta `k_e = 2` mejores individuos **factibles distintos** (`V === 0`) en cada generación. Si no hay factibles, genera toda la población por reproducción.

## 3. Operadores Evolutivos (AG-E y AG-R)
- **Selección:** torneo determinista de tamaño `k = 3`.
- **Cruce:** un punto con probabilidad `p_c = 0.85` (entre los 2 cortes posibles en 3 genes). Si no cruza, clona `padre1`.
- **Mutación:** gaussiana independiente por gen con `p_m = 0.15` y `sigma_j = 10%` del rango del gen (`sigma_tam = 6.0`, `sigma_brix = 1.1`, `sigma_def = 3.0`), recortada (`clamp`) a los límites `[min, max]`.
- **Conjunto de visitados (`Set`):** clave discretizada `${Math.floor(x_tam)}_${Math.floor(10 * x_brix)}_${Math.floor(x_def)}` para contar **estados únicos evaluados** (equivalente a nodos expandidos).

## 4. Niveles de Dificultad (Presupuesto máximo = N * (T + 1))
- **Nivel 1 (Fácil):** `tau_tam = 30`, `tau_brix = 8.0`, `tau_def = 20`, `N = 40`, `T = 30` (1,240 evals).
- **Nivel 2 (Medio):** `tau_tam = 45`, `tau_brix = 10.5`, `tau_def = 10`, `N = 60`, `T = 40` (2,460 evals).
- **Nivel 3 (Difícil):** `tau_tam = 60`, `tau_brix = 12.5`, `tau_def = 3`, `N = 80`, `T = 50` (4,080 evals).

# Product Context: Entregables y Protocolo Experimental

## Protocolo de 270 Corridas (Reproducibles)
- 3 niveles × 3 algoritmos × 30 semillas (`seed = 1` a `seed = 30`).
- **Comprobaciones obligatorias:**
  1. Misma semilla produce exactamente el mismo resultado (salvo tiempo).
  2. Ningún gen sale de sus límites `[20,80]`, `[5,16]`, `[0,30]`.
  3. Caso de prueba manual verificado: Nivel 3 con `g = [75, 11.5, 2]` debe dar `Q ≈ 77.34`, `V = 4`, `f_E ≈ 73.34`, `f_R ≈ -51.46`.
- **Métricas a reportar (media μ ± desviación estándar muestral σ):**
  - Tabla III: `t_alg (ms)`, `Estados únicos`, `Q mejor` (solo corridas válidas), `Costo C = 100 - Q`.
  - Tabla IV: `Corridas válidas (%)`, `Individuos factibles (%)` en población final (o todas las muestras en BA), `Violación media de calibre (mm)`, `Violación media de defecto (%)`.

## Requisitos de la Interfaz Gráfica (GUI)
- Elegir algoritmo (`BA`, `AG-E`, `AG-R`), nivel (`1`, `2`, `3`), semilla y parámetros sin editar código.
- Controles de animación: **Ejecutar, Pausar/Reanudar, Paso a Paso, Reiniciar** y velocidad.
- Plano 2D en Canvas: **Eje X = Calibre (20–80 mm)**, **Eje Y = °Brix (5–16)**, con líneas punteadas en `tau_tam` y `tau_brix` y sombreado de la zona factible.
- Colores claros: **Rojo** (inviable, `V > 0`), **Amarillo** (factible, `V === 0`), **Verde brillante con borde blanco** (mejor solución / élite).
- Al pasar el cursor o hacer clic en un punto, mostrar sus 3 genes (`tam`, `brix`, `defecto %`), `Q` y `V` (explicando visualmente por qué un punto dentro del cuadrante puede ser rojo si excede `tau_def`).
- Mostrar métricas separadas: `t_alg (ms)` vs. `t_anim (ms)`, generación actual, mejor `Q`, costo `C`, violación `V` y estados únicos.
- Pestaña/vista de **Experimentos y Gráficas (270 corridas)** que permita correr el benchmark completo en vivo y descargar las gráficas (Figs. 3, 4 y 5) en PNG para el artículo IEEE.

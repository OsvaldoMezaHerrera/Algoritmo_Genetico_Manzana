# Reglas del Proyecto y Memoria Persistente (Optimización con Restricciones — Selección de Manzana AG)

## Idioma y Rigor
- Responde, comenta y diseña toda la interfaz 100% en español técnico.
- Nivel de acabado: proyecto de 7.º cuatrimestre de ingeniería con rigor matemático y experimental.
- Respeta al pie de la letra las fórmulas, constantes y protocolo de `memory-bank/projectbrief.md` y `memory-bank/productContext.md`.
- **Regla de Oro de Arquitectura:** El motor algorítmico (`src/engine/`) NO puede tener dependencias de React, DOM ni Canvas. El tiempo de búsqueda (`t_alg`) debe cronometrarse estrictamente aislado antes de iniciar cualquier renderizado o animación (`t_anim`).
- No des ninguna tarea por terminada sin verificar con `npm run build` (y `npm run benchmark` cuando exista).

## Sistema Memory Bank (Obligatorio)
Al iniciar cualquier sesión o tarea, lee primero todos los archivos en `memory-bank/`:
- `memory-bank/projectbrief.md`: modelo matemático exacto, operadores, restricciones y niveles.
- `memory-bank/productContext.md`: entregables de la rúbrica, protocolo de 270 corridas y métricas.
- `memory-bank/techContext.md`: stack, PRNG con semilla (Mulberry32) y comandos.
- `memory-bank/systemPatterns.md`: arquitectura desacoplada Motor -> Controlador -> GUI.
- `memory-bank/activeContext.md`: foco actual.
- `memory-bank/progress.md`: avance por módulo.

Al terminar cada módulo, actualiza `memory-bank/activeContext.md` y `memory-bank/progress.md`.

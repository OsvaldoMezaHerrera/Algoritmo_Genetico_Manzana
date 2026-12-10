#!/usr/bin/env python3
"""
Script CLI reproducible en Python 3 para verificar el motor algorítmico
y ejecutar el protocolo experimental de 270 corridas (3 niveles × 3 algoritmos × 30 semillas).

Uso directo:
  python3 backend/run_benchmarks.py
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.engine import (  # noqa: E402
    format_markdown_tables,
    run_full_benchmark,
    run_verification_tests,
)


def main() -> int:
    output_json_path = PROJECT_ROOT / "docs" / "resultados_benchmark.json"

    print("================================================================================")
    print("  OPTIMIZACIÓN CON RESTRICCIONES EN SELECCIÓN DE MANZANA — BENCHMARK PYTHON 3")
    print("================================================================================\n")

    # 1. Pruebas obligatorias de verificación
    print("1) Ejecutando pruebas unitarias de verificación del modelo matemático (Python 3)...\n")
    verification = run_verification_tests()

    for check in verification["checks"]:
        badge = "[OK]" if check["passed"] else "[FALLO]"
        print(f"  {badge} {check['name']}")
        print(f"       -> {check['detail']}")
    print("")

    if not verification["allPassed"]:
        print(
            "ERROR: Falló al menos una prueba de verificación obligatoria. Abortando.",
            file=sys.stderr,
        )
        return 1

    # 2. Ejecución de las 270 corridas experimentales
    print(
        "2) Ejecutando protocolo experimental de 270 corridas "
        "(3 niveles × 3 algoritmos × 30 semillas)...\n"
    )
    benchmark_data = run_full_benchmark()
    markdown_tables = format_markdown_tables(benchmark_data)

    print(markdown_tables["tableIII"])
    print("")
    print(markdown_tables["tableIV"])
    print("")

    # 3. Exportación a docs/resultados_benchmark.json
    output_json_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "engine": "Python 3",
        "verification": verification,
        **benchmark_data,
    }
    output_json_path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    total_ms = benchmark_data["protocol"]["totalBenchMs"]
    total_runs = benchmark_data["protocol"]["totalRuns"]
    rel_path = output_json_path.relative_to(PROJECT_ROOT)

    print("--------------------------------------------------------------------------------")
    print(f"Protocolo completado en {total_ms:.1f} ms ({total_runs} corridas en Python 3).")
    print(f"Resultados guardados en: {rel_path}")
    print("================================================================================")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

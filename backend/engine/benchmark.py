"""
Protocolo de verificación unitaria y benchmark experimental reproducible (270 corridas) en Python 3.
Utiliza únicamente la librería estándar (`math`, `time`).
"""

from __future__ import annotations

import math
import time
from typing import Any, Callable, Sequence

from .problem import (
    LEVELS,
    are_genes_in_bounds,
    clamp_genes,
    resolve_config,
    evaluate_individual,
)
from .algorithms import ALGORITHMS, run_algorithm

BENCHMARK_SEEDS: tuple[int, ...] = tuple(range(1, 31))
LEVEL_IDS: tuple[int, ...] = (1, 2, 3)
ALGORITHM_IDS: tuple[str, ...] = ("BA", "AG-E", "AG-R")


def compute_mean_std(values: Sequence[float]) -> dict[str, Any]:
    """
    Calcula media aritmética (μ) y desviación estándar muestral (σ, con n - 1 grados de libertad).
    """
    n = len(values)
    if n == 0:
        return {"mean": None, "std": None, "min": None, "max": None, "n": 0}

    total = 0.0
    min_val = float(values[0])
    max_val = float(values[0])
    for val in values:
        v = float(val)
        total += v
        if v < min_val:
            min_val = v
        if v > max_val:
            max_val = v

    mean = total / n
    if n == 1:
        return {"mean": mean, "std": 0.0, "min": min_val, "max": max_val, "n": 1}

    sq_diff_sum = 0.0
    for val in values:
        diff = float(val) - mean
        sq_diff_sum += diff * diff

    variance = sq_diff_sum / (n - 1)
    std = math.sqrt(variance)

    return {"mean": mean, "std": std, "min": min_val, "max": max_val, "n": n}


def run_verification_tests() -> dict[str, Any]:
    """
    Ejecuta las 3 comprobaciones obligatorias del protocolo experimental:
    1. Determinismo: misma semilla produce exactamente el mismo resultado (salvo tiempo).
    2. Dominio: ningún gen sale de sus límites [20,80], [5,16], [0,30].
    3. Caso manual Nivel 3 con g = [75, 11.5, 2]: Q ≈ 77.34, V = 4, f_E ≈ 73.34, f_R ≈ -51.46.
    """
    checks: list[dict[str, Any]] = []

    # Prueba 1: Reproducibilidad determinista por semilla
    determinism_passed = True
    determinism_details: list[str] = []

    for alg_id in ALGORITHM_IDS:
        r1 = run_algorithm(alg_id, {"level": 3, "recordHistory": False}, 17)
        r2 = run_algorithm(alg_id, {"level": 3, "recordHistory": False}, 17)

        same_genes = r1["best"]["genes"] == r2["best"]["genes"]
        same_metrics = (
            r1["best"]["Q"] == r2["best"]["Q"]
            and r1["best"]["V"] == r2["best"]["V"]
            and r1["uniqueStates"] == r2["uniqueStates"]
            and r1["evaluations"] == r2["evaluations"]
            and r1["finalStats"]["feasiblePct"] == r2["finalStats"]["feasiblePct"]
        )
        if not same_genes or not same_metrics:
            determinism_passed = False

        determinism_details.append(
            f"{alg_id}(seed=17): Q={r1['best']['Q']:.4f}, estados={r1['uniqueStates']}"
        )

    checks.append(
        {
            "id": "determinismo_semilla",
            "name": "Misma semilla produce idéntico resultado",
            "passed": determinism_passed,
            "detail": " | ".join(determinism_details),
        }
    )

    # Prueba 2: Respeto estricto de los límites de cada gen en todas las generaciones y clamp extremo
    bounds_passed = True
    inspected_individuals = 0

    clamped_low = clamp_genes([-10.0, -5.0, -3.0])
    clamped_high = clamp_genes([150.0, 40.0, 99.0])
    if not are_genes_in_bounds(clamped_low) or not are_genes_in_bounds(clamped_high):
        bounds_passed = False

    for level_id in LEVEL_IDS:
        for alg_id in ALGORITHM_IDS:
            run = run_algorithm(alg_id, {"level": level_id, "recordHistory": True}, 9)
            for step in run["history"]:
                for ind in step["population"]:
                    inspected_individuals += 1
                    if not are_genes_in_bounds(ind["genes"]):
                        bounds_passed = False

    checks.append(
        {
            "id": "limites_genes",
            "name": "Genes dentro de rango [20,80], [5,16], [0,30]",
            "passed": bounds_passed,
            "detail": f"{inspected_individuals} individuos verificados en historial completo + pruebas de borde",
        }
    )

    # Prueba 3: Caso manual Nivel 3 con g = [75, 11.5, 2]
    lvl3_cfg = resolve_config(3)
    manual_ind = evaluate_individual([75.0, 11.5, 2.0], lvl3_cfg)
    expected_q = 100.0 * (0.35 * (55.0 / 60.0) + 0.45 * (6.5 / 11.0) + 0.20 * (28.0 / 30.0))
    expected_v = 4.0
    expected_fe = expected_q - expected_v
    expected_fr = expected_q - (100.0 + 1.8 * 16.0)

    manual_passed = (
        abs(manual_ind["Q"] - expected_q) < 1e-9
        and abs(manual_ind["Q"] - 77.34) < 0.01
        and abs(manual_ind["V"] - expected_v) < 1e-9
        and abs(manual_ind["fE"] - expected_fe) < 1e-9
        and abs(manual_ind["fE"] - 73.34) < 0.01
        and abs(manual_ind["fR"] - expected_fr) < 1e-9
        and abs(manual_ind["fR"] - (-51.46)) < 0.01
        and manual_ind["hash"] == "75_115_2"
    )

    checks.append(
        {
            "id": "caso_manual_nivel_3",
            "name": "Caso manual Nivel 3 g=[75, 11.5, 2]",
            "passed": manual_passed,
            "detail": (
                f"Q={manual_ind['Q']:.2f} (esp. 77.34), C={manual_ind['C']:.2f}, "
                f"V={manual_ind['V']:.0f} (esp. 4), f_E={manual_ind['fE']:.2f} (esp. 73.34), "
                f"f_R={manual_ind['fR']:.2f} (esp. -51.46), hash={manual_ind['hash']}"
            ),
            "values": {
                "Q": manual_ind["Q"],
                "C": manual_ind["C"],
                "V": manual_ind["V"],
                "fE": manual_ind["fE"],
                "fR": manual_ind["fR"],
                "hash": manual_ind["hash"],
            },
        }
    )

    all_passed = all(c["passed"] for c in checks)

    return {
        "allPassed": all_passed,
        "checks": checks,
    }


def run_full_benchmark(
    seeds: Sequence[int] | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> dict[str, Any]:
    """
    Ejecuta el protocolo completo de 270 corridas (3 niveles × 3 algoritmos × 30 semillas)
    y calcula media (μ) y desviación estándar muestral (σ) para las Tablas III y IV y gráficas.
    """
    active_seeds = list(seeds) if seeds is not None else list(BENCHMARK_SEEDS)
    total_runs = len(LEVEL_IDS) * len(ALGORITHM_IDS) * len(active_seeds)

    t_bench_start = time.perf_counter() * 1000.0
    cells: list[dict[str, Any]] = []
    runs: list[dict[str, Any]] = []
    completed = 0

    # Calentamiento ligero inicial del intérprete
    for alg_id in ALGORITHM_IDS:
        run_algorithm(alg_id, {"level": 1, "recordHistory": False}, 999)

    for level_id in LEVEL_IDS:
        level_meta = LEVELS[level_id]

        for alg_id in ALGORITHM_IDS:
            cell_runs: list[dict[str, Any]] = []

            for seed in active_seeds:
                res = run_algorithm(
                    alg_id,
                    {"level": level_id, "recordHistory": False},
                    seed,
                )
                cell_runs.append(res)

                best = res["best"]
                best_feasible = res["bestFeasible"]
                f_stats = res["finalStats"]

                runs.append(
                    {
                        "level": level_id,
                        "algorithm": alg_id,
                        "seed": seed,
                        "validRun": res["validRun"],
                        "tAlgMs": res["tAlgMs"],
                        "uniqueStates": res["uniqueStates"],
                        "evaluations": res["evaluations"],
                        "bestGenes": best["genes"] if best is not None else None,
                        "bestQ": best["Q"] if best is not None else None,
                        "bestC": best["C"] if best is not None else None,
                        "bestV": best["V"] if best is not None else None,
                        "bestFeasibleQ": best_feasible["Q"] if best_feasible is not None else None,
                        "feasiblePct": f_stats["feasiblePct"],
                        "meanViolTam": f_stats["meanViolTam"],
                        "meanViolBrix": f_stats["meanViolBrix"],
                        "meanViolDef": f_stats["meanViolDef"],
                        "meanV": f_stats["meanV"],
                    }
                )

                completed += 1
                if on_progress is not None:
                    on_progress(completed, total_runs)

            valid_runs = [r for r in cell_runs if r["validRun"]]
            valid_runs_count = len(valid_runs)
            valid_runs_pct = (valid_runs_count / len(active_seeds)) * 100.0

            t_alg_stats = compute_mean_std([r["tAlgMs"] for r in cell_runs])
            unique_states_stats = compute_mean_std([r["uniqueStates"] for r in cell_runs])
            best_q_valid_stats = compute_mean_std([r["best"]["Q"] for r in valid_runs])
            best_c_valid_stats = compute_mean_std([r["best"]["C"] for r in valid_runs])

            feasible_pct_stats = compute_mean_std(
                [r["finalStats"]["feasiblePct"] for r in cell_runs]
            )
            viol_tam_stats = compute_mean_std(
                [r["finalStats"]["meanViolTam"] for r in cell_runs]
            )
            viol_brix_stats = compute_mean_std(
                [r["finalStats"]["meanViolBrix"] for r in cell_runs]
            )
            viol_def_stats = compute_mean_std(
                [r["finalStats"]["meanViolDef"] for r in cell_runs]
            )

            num_steps = int(level_meta["T"]) + 1
            convergence_curve: list[dict[str, Any]] = []
            for g in range(num_steps):
                gen_qs: list[float] = []
                gen_feas_pcts: list[float] = []
                for r in cell_runs:
                    step = r["convergence"][g]
                    if step["bestQ"] is not None:
                        gen_qs.append(step["bestQ"])
                    gen_feas_pcts.append(step["feasiblePct"])

                q_stat = compute_mean_std(gen_qs)
                f_stat = compute_mean_std(gen_feas_pcts)
                convergence_curve.append(
                    {
                        "gen": g,
                        "meanBestQ": q_stat["mean"],
                        "stdBestQ": q_stat["std"],
                        "validCountAtGen": q_stat["n"],
                        "meanFeasiblePct": f_stat["mean"],
                        "stdFeasiblePct": f_stat["std"],
                    }
                )

            cells.append(
                {
                    "level": level_id,
                    "levelName": level_meta["name"],
                    "algorithm": alg_id,
                    "algorithmName": ALGORITHMS[alg_id]["name"],
                    "totalRuns": len(active_seeds),
                    "validRunsCount": valid_runs_count,
                    "validRunsPct": valid_runs_pct,
                    "tableIII": {
                        "tAlgMs": t_alg_stats,
                        "uniqueStates": unique_states_stats,
                        "bestQValid": best_q_valid_stats,
                        "costCValid": best_c_valid_stats,
                    },
                    "tableIV": {
                        "validRunsPct": valid_runs_pct,
                        "validRunsCount": valid_runs_count,
                        "feasiblePct": feasible_pct_stats,
                        "violTamMm": viol_tam_stats,
                        "violBrix": viol_brix_stats,
                        "violDefPct": viol_def_stats,
                    },
                    "convergenceCurve": convergence_curve,
                }
            )

    total_bench_ms = (time.perf_counter() * 1000.0) - t_bench_start

    return {
        "protocol": {
            "totalRuns": total_runs,
            "levels": list(LEVEL_IDS),
            "algorithms": list(ALGORITHM_IDS),
            "seedRange": [active_seeds[0], active_seeds[-1]],
            "seedsCount": len(active_seeds),
            "totalBenchMs": total_bench_ms,
            "engine": "Python 3",
        },
        "cells": cells,
        "runs": runs,
    }


def _fmt_mean_std(stat: dict[str, Any] | None, decimals: int = 2) -> str:
    """Formatea un par media ± desviación estándar muestral con precisión fija."""
    if not stat or stat.get("mean") is None or stat.get("n", 0) == 0:
        return "N/A"
    return f"{stat['mean']:.{decimals}f} ± {stat['std']:.{decimals}f}"


def format_markdown_tables(benchmark_data: dict[str, Any]) -> dict[str, str]:
    """Genera las Tablas III y IV formateadas en Markdown listas para consola o reporte."""
    lines_iii = [
        "### Tabla III. Desempeño de búsqueda y calidad comercial (30 corridas por celda, μ ± σ)",
        "",
        "| Nivel | Algoritmo | t_alg (ms) | Estados únicos | Q mejor (válidas) | Costo C = 100 - Q |",
        "| :---: | :--- | :---: | :---: | :---: | :---: |",
    ]

    lines_iv = [
        "### Tabla IV. Cumplimiento normativo y violaciones medias (30 corridas por celda, μ ± σ)",
        "",
        "| Nivel | Algoritmo | Corridas válidas (%) | Individuos factibles (%) | Violación calibre (mm) | Violación defecto (%) |",
        "| :---: | :--- | :---: | :---: | :---: | :---: |",
    ]

    for cell in benchmark_data["cells"]:
        lvl_label = f"{cell['level']} ({cell['levelName']})"
        t3 = cell["tableIII"]
        t4 = cell["tableIV"]

        lines_iii.append(
            f"| {lvl_label} | **{cell['algorithm']}** | {_fmt_mean_std(t3['tAlgMs'], 3)} | "
            f"{_fmt_mean_std(t3['uniqueStates'], 1)} | {_fmt_mean_std(t3['bestQValid'], 2)} | "
            f"{_fmt_mean_std(t3['costCValid'], 2)} |"
        )

        lines_iv.append(
            f"| {lvl_label} | **{cell['algorithm']}** | {t4['validRunsPct']:.1f}% "
            f"({t4['validRunsCount']}/{cell['totalRuns']}) | {_fmt_mean_std(t4['feasiblePct'], 2)} | "
            f"{_fmt_mean_std(t4['violTamMm'], 2)} | {_fmt_mean_std(t4['violDefPct'], 2)} |"
        )

    t3_str = "\n".join(lines_iii)
    t4_str = "\n".join(lines_iv)
    return {
        "tableIII": t3_str,
        "tableIV": t4_str,
        "combined": f"{t3_str}\n\n{t4_str}",
    }

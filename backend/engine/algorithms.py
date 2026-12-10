"""
Motor algorítmico puro en Python 3 (sin dependencias de interfaz gráfica).
Implementa Búsqueda Aleatoria (BA), AG Estándar (AG-E) y AG-Restringido (AG-R)
con elitismo factible (k_e = 2), firma uniforme y cronometría estrictamente aislada
mediante `time.perf_counter() * 1000` (en milisegundos).
"""

from __future__ import annotations

import time
from typing import Any, Sequence

from .rng import Mulberry32RNG, create_rng
from .problem import (
    GENE_BOUNDS,
    GENE_ARRAY_BOUNDS,
    clamp,
    resolve_config,
    evaluate_individual,
)

ALGORITHMS: dict[str, dict[str, str]] = {
    "BA": {
        "id": "BA",
        "shortName": "BA",
        "name": "Búsqueda Aleatoria",
    },
    "AG-E": {
        "id": "AG-E",
        "shortName": "AG-E",
        "name": "AG Estándar (Penalización Lineal)",
    },
    "AG-R": {
        "id": "AG-R",
        "shortName": "AG-R",
        "name": "AG-Restringido (Propuesta)",
    },
}


def _sample_uniform_genes(rng: Mulberry32RNG) -> list[float]:
    """Genera un vector cromosómico aleatorio uniforme dentro del espacio de búsqueda."""
    return [
        rng.next_range(GENE_BOUNDS["tam"]["min"], GENE_BOUNDS["tam"]["max"]),
        rng.next_range(GENE_BOUNDS["brix"]["min"], GENE_BOUNDS["brix"]["max"]),
        rng.next_range(GENE_BOUNDS["def"]["min"], GENE_BOUNDS["def"]["max"]),
    ]


def _are_genes_distinct(
    genes_a: Sequence[float], genes_b: Sequence[float], eps: float = 1e-9
) -> bool:
    """Determina si dos cromosomas continuos son distintos (evita clones en el elitismo)."""
    return (
        abs(genes_a[0] - genes_b[0]) > eps
        or abs(genes_a[1] - genes_b[1]) > eps
        or abs(genes_a[2] - genes_b[2]) > eps
    )


def tournament_select(
    population: Sequence[dict[str, Any]],
    k: int,
    fitness_key: str,
    rng: Mulberry32RNG,
) -> dict[str, Any]:
    """Selección por torneo determinista de tamaño k sobre la métrica de aptitud indicada."""
    pop_len = len(population)
    winner = population[rng.next_int(pop_len)]
    for _ in range(1, k):
        contender = population[rng.next_int(pop_len)]
        if contender[fitness_key] > winner[fitness_key]:
            winner = contender
    return winner


def crossover_one_point(
    genes1: Sequence[float],
    genes2: Sequence[float],
    pc: float,
    rng: Mulberry32RNG,
) -> list[float]:
    """
    Cruce de un punto con probabilidad p_c entre los 2 cortes posibles de un cromosoma de 3 genes.
    Si no ocurre cruce, clona íntegramente a padre1.
    """
    if rng.next() < pc:
        cut = rng.next_int(2) + 1  # Corte en posición 1 o 2
        if cut == 1:
            return [genes1[0], genes2[1], genes2[2]]
        return [genes1[0], genes1[1], genes2[2]]
    return [genes1[0], genes1[1], genes1[2]]


def mutate_gaussian(
    genes: Sequence[float],
    pm: float,
    sigmas: Sequence[float],
    rng: Mulberry32RNG,
) -> list[float]:
    """
    Mutación gaussiana independiente por gen con probabilidad p_m y desviación sigma_j,
    aplicando recorte (clamp) inmediato a los límites del dominio.
    """
    next_genes = [genes[0], genes[1], genes[2]]
    for j in range(3):
        if rng.next() < pm:
            bounds = GENE_ARRAY_BOUNDS[j]
            mutated = next_genes[j] + rng.next_gaussian(0.0, sigmas[j])
            next_genes[j] = clamp(mutated, bounds["min"], bounds["max"])
    return next_genes


def extract_feasible_elites(
    population: Sequence[dict[str, Any]], elitism_count: int
) -> list[dict[str, Any]]:
    """Extrae hasta k_e mejores individuos factibles (V == 0) distintos ordenados por Q descendente."""
    if elitism_count <= 0:
        return []
    feasibles = [ind for ind in population if ind["feasible"]]
    if not feasibles:
        return []

    feasibles.sort(key=lambda ind: ind["Q"], reverse=True)

    elites = [feasibles[0]]
    for candidate in feasibles[1:]:
        if len(elites) >= elitism_count:
            break
        if all(_are_genes_distinct(candidate["genes"], elite["genes"]) for elite in elites):
            elites.append(candidate)
    return elites


def _summarize_population(individuals: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Calcula estadísticas agregadas de factibilidad y violación sobre un conjunto de individuos."""
    count = len(individuals)
    if count == 0:
        return {
            "totalCount": 0,
            "feasibleCount": 0,
            "feasiblePct": 0.0,
            "meanViolTam": 0.0,
            "meanViolBrix": 0.0,
            "meanViolDef": 0.0,
            "meanV": 0.0,
            "meanQ": 0.0,
        }

    feasible_count = 0
    sum_v_tam = 0.0
    sum_v_brix = 0.0
    sum_v_def = 0.0
    sum_v = 0.0
    sum_q = 0.0

    for ind in individuals:
        if ind["feasible"]:
            feasible_count += 1
        sum_v_tam += ind["vTam"]
        sum_v_brix += ind["vBrix"]
        sum_v_def += ind["vDef"]
        sum_v += ind["V"]
        sum_q += ind["Q"]

    return {
        "totalCount": count,
        "feasibleCount": feasible_count,
        "feasiblePct": (feasible_count / count) * 100.0,
        "meanViolTam": sum_v_tam / count,
        "meanViolBrix": sum_v_brix / count,
        "meanViolDef": sum_v_def / count,
        "meanV": sum_v / count,
        "meanQ": sum_q / count,
    }


def run_random_search(
    config: int | dict[str, Any], seed: int = 1
) -> dict[str, Any]:
    """
    1. Búsqueda Aleatoria (BA):
    Genera N * (T + 1) muestras uniformes independientes y conserva el mejor factible (si existe).
    Estructura las muestras en T + 1 bloques de tamaño N para reproducción paso a paso en la GUI.
    """
    cfg = resolve_config(config)
    record_history = cfg.get("recordHistory") is not False
    n_pop = int(cfg["N"])
    t_gen = int(cfg["T"])

    t_start = time.perf_counter() * 1000.0

    rng = create_rng(seed)
    visited: set[str] = set()
    history: list[dict[str, Any]] = []
    convergence: list[dict[str, Any]] = []

    best_feasible: dict[str, Any] | None = None
    best_infeasible: dict[str, Any] | None = None
    evaluations = 0

    total_feasible_count = 0
    sum_v_tam = 0.0
    sum_v_brix = 0.0
    sum_v_def = 0.0
    sum_v = 0.0
    sum_q = 0.0

    for gen in range(t_gen + 1):
        batch: list[dict[str, Any]] | None = [] if record_history else None
        batch_feasible = 0

        for _ in range(n_pop):
            genes = _sample_uniform_genes(rng)
            ind = evaluate_individual(genes, cfg)
            evaluations += 1
            visited.add(ind["hash"])

            if ind["feasible"]:
                total_feasible_count += 1
                batch_feasible += 1
                if best_feasible is None or ind["Q"] > best_feasible["Q"]:
                    best_feasible = ind
            elif (
                best_infeasible is None
                or ind["V"] < best_infeasible["V"]
                or (ind["V"] == best_infeasible["V"] and ind["Q"] > best_infeasible["Q"])
            ):
                best_infeasible = ind

            sum_v_tam += ind["vTam"]
            sum_v_brix += ind["vBrix"]
            sum_v_def += ind["vDef"]
            sum_v += ind["V"]
            sum_q += ind["Q"]

            if batch is not None:
                batch.append(ind)

        current_best = best_feasible if best_feasible is not None else best_infeasible
        unique_count = len(visited)

        convergence.append(
            {
                "gen": gen,
                "bestQ": best_feasible["Q"] if best_feasible is not None else None,
                "bestC": best_feasible["C"] if best_feasible is not None else None,
                "bestV": current_best["V"] if current_best is not None else None,
                "feasiblePct": (batch_feasible / n_pop) * 100.0,
                "uniqueStates": unique_count,
            }
        )

        if batch is not None:
            history.append(
                {
                    "gen": gen,
                    "population": batch,
                    "elites": [best_feasible] if best_feasible is not None else [],
                    "best": current_best,
                    "bestFeasible": best_feasible,
                    "uniqueStates": unique_count,
                    "feasibleCount": batch_feasible,
                }
            )

    best = best_feasible if best_feasible is not None else best_infeasible
    unique_states = len(visited)

    t_end = time.perf_counter() * 1000.0
    t_alg_ms = t_end - t_start

    final_stats = {
        "totalCount": evaluations,
        "feasibleCount": total_feasible_count,
        "feasiblePct": (total_feasible_count / evaluations) * 100.0 if evaluations > 0 else 0.0,
        "meanViolTam": sum_v_tam / evaluations if evaluations > 0 else 0.0,
        "meanViolBrix": sum_v_brix / evaluations if evaluations > 0 else 0.0,
        "meanViolDef": sum_v_def / evaluations if evaluations > 0 else 0.0,
        "meanV": sum_v / evaluations if evaluations > 0 else 0.0,
        "meanQ": sum_q / evaluations if evaluations > 0 else 0.0,
    }

    return {
        "algorithm": "BA",
        "level": cfg["level"],
        "seed": int(seed),
        "best": best,
        "bestFeasible": best_feasible,
        "validRun": bool(best is not None and best["feasible"]),
        "uniqueStates": unique_states,
        "evaluations": evaluations,
        "tAlgMs": t_alg_ms,
        "history": history,
        "convergence": convergence,
        "finalStats": final_stats,
    }


def _run_evolutionary_search(
    config: int | dict[str, Any], seed: int, mode: str
) -> dict[str, Any]:
    """Núcleo compartido para AG-E y AG-R parametrizado por función de aptitud y elitismo factible."""
    cfg = resolve_config(config)
    record_history = cfg.get("recordHistory") is not False
    n_pop = int(cfg["N"])
    t_gen = int(cfg["T"])
    tournament_k = int(cfg["tournamentK"])
    pc = float(cfg["pc"])
    pm = float(cfg["pm"])
    sigma_ratio = float(cfg["sigmaRatio"])

    is_restricted = mode == "AG-R"
    fitness_key = "fR" if is_restricted else "fE"
    elitism_count = int(cfg["elitismCount"]) if is_restricted else 0

    sigmas = (
        GENE_BOUNDS["tam"]["range"] * sigma_ratio,
        GENE_BOUNDS["brix"]["range"] * sigma_ratio,
        GENE_BOUNDS["def"]["range"] * sigma_ratio,
    )

    t_start = time.perf_counter() * 1000.0

    rng = create_rng(seed)
    visited: set[str] = set()
    history: list[dict[str, Any]] = []
    convergence: list[dict[str, Any]] = []

    best: dict[str, Any] | None = None
    best_feasible: dict[str, Any] | None = None
    evaluations = 0

    # Generación inicial t = 0
    population: list[dict[str, Any]] = []
    gen_feasible_count = 0

    for _ in range(n_pop):
        genes = _sample_uniform_genes(rng)
        ind = evaluate_individual(genes, cfg)
        evaluations += 1
        visited.add(ind["hash"])
        population.append(ind)

        if best is None or ind[fitness_key] > best[fitness_key]:
            best = ind
        if ind["feasible"]:
            gen_feasible_count += 1
            if best_feasible is None or ind["Q"] > best_feasible["Q"]:
                best_feasible = ind

    initial_elites = (
        extract_feasible_elites(population, elitism_count) if is_restricted else []
    )
    unique_count = len(visited)

    convergence.append(
        {
            "gen": 0,
            "bestQ": best_feasible["Q"] if best_feasible is not None else None,
            "bestC": best_feasible["C"] if best_feasible is not None else None,
            "bestV": best["V"] if best is not None else None,
            "bestFitness": best[fitness_key] if best is not None else None,
            "feasiblePct": (gen_feasible_count / n_pop) * 100.0,
            "uniqueStates": unique_count,
        }
    )

    if record_history:
        history.append(
            {
                "gen": 0,
                "population": population,
                "elites": initial_elites,
                "best": best,
                "bestFeasible": best_feasible,
                "uniqueStates": unique_count,
                "feasibleCount": gen_feasible_count,
            }
        )

    # Ciclo generacional t = 1 .. T
    for gen in range(1, t_gen + 1):
        next_population: list[dict[str, Any]] = []
        current_gen_feasible = 0

        if is_restricted and elitism_count > 0:
            elites = extract_feasible_elites(population, elitism_count)
            for elite in elites:
                next_population.append(elite)
                current_gen_feasible += 1

        while len(next_population) < n_pop:
            parent1 = tournament_select(population, tournament_k, fitness_key, rng)
            parent2 = tournament_select(population, tournament_k, fitness_key, rng)
            crossed_genes = crossover_one_point(parent1["genes"], parent2["genes"], pc, rng)
            mutated_genes = mutate_gaussian(crossed_genes, pm, sigmas, rng)

            child = evaluate_individual(mutated_genes, cfg)
            evaluations += 1
            visited.add(child["hash"])
            next_population.append(child)

            if best is None or child[fitness_key] > best[fitness_key]:
                best = child
            if child["feasible"]:
                current_gen_feasible += 1
                if best_feasible is None or child["Q"] > best_feasible["Q"]:
                    best_feasible = child

        population = next_population
        gen_elites = (
            extract_feasible_elites(population, elitism_count) if is_restricted else []
        )
        unique_count = len(visited)

        convergence.append(
            {
                "gen": gen,
                "bestQ": best_feasible["Q"] if best_feasible is not None else None,
                "bestC": best_feasible["C"] if best_feasible is not None else None,
                "bestV": best["V"] if best is not None else None,
                "bestFitness": best[fitness_key] if best is not None else None,
                "feasiblePct": (current_gen_feasible / n_pop) * 100.0,
                "uniqueStates": unique_count,
            }
        )

        if record_history:
            history.append(
                {
                    "gen": gen,
                    "population": population,
                    "elites": gen_elites,
                    "best": best,
                    "bestFeasible": best_feasible,
                    "uniqueStates": unique_count,
                    "feasibleCount": current_gen_feasible,
                }
            )

    unique_states = len(visited)

    t_end = time.perf_counter() * 1000.0
    t_alg_ms = t_end - t_start

    final_stats = _summarize_population(population)

    return {
        "algorithm": mode,
        "level": cfg["level"],
        "seed": int(seed),
        "best": best,
        "bestFeasible": best_feasible,
        "validRun": bool(best is not None and best["feasible"]),
        "uniqueStates": unique_states,
        "evaluations": evaluations,
        "tAlgMs": t_alg_ms,
        "history": history,
        "convergence": convergence,
        "finalStats": final_stats,
    }


def run_standard_ga(
    config: int | dict[str, Any], seed: int = 1
) -> dict[str, Any]:
    """
    2. AG Estándar (AG-E):
    Penalización lineal f_E = Q - V, sin elitismo, archivo externo del mejor global para reporte.
    """
    return _run_evolutionary_search(config, seed, "AG-E")


def run_restricted_ga(
    config: int | dict[str, Any], seed: int = 1
) -> dict[str, Any]:
    """
    3. AG-Restringido (AG-R, Propuesta):
    Penalización cuadrática desplazada f_R (inviables < 0) + elitismo factible de hasta k_e = 2 distintos.
    """
    return _run_evolutionary_search(config, seed, "AG-R")


def run_algorithm(
    algorithm_id: str, config: int | dict[str, Any], seed: int = 1
) -> dict[str, Any]:
    """Despachador uniforme por identificador de algoritmo ('BA', 'AG-E', 'AG-R')."""
    if algorithm_id == "BA":
        return run_random_search(config, seed)
    if algorithm_id == "AG-E":
        return run_standard_ga(config, seed)
    if algorithm_id == "AG-R":
        return run_restricted_ga(config, seed)
    raise ValueError(f"Algoritmo desconocido: {algorithm_id}. Use 'BA', 'AG-E' o 'AG-R'.")

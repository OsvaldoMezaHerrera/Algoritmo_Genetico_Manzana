"""
Definición formal del problema de optimización con restricciones
para la selección de manzana (niveles, normalización, calidad Q, violación V y aptitudes).
"""

from __future__ import annotations

import math
from typing import Any, Sequence

GENE_BOUNDS: dict[str, dict[str, Any]] = {
    "tam": {
        "min": 20.0,
        "max": 80.0,
        "range": 60.0,
        "sigma": 6.0,
        "unit": "mm",
        "label": "Calibre",
    },
    "brix": {
        "min": 5.0,
        "max": 16.0,
        "range": 11.0,
        "sigma": 1.1,
        "unit": "°Brix",
        "label": "Azúcares",
    },
    "def": {
        "min": 0.0,
        "max": 30.0,
        "range": 30.0,
        "sigma": 3.0,
        "unit": "%",
        "label": "Defecto",
    },
}

GENE_ARRAY_BOUNDS: tuple[dict[str, Any], ...] = (
    GENE_BOUNDS["tam"],
    GENE_BOUNDS["brix"],
    GENE_BOUNDS["def"],
)

PENALTY_CONSTANTS: dict[str, float] = {
    "K0": 100.0,
    "lambda": 1.8,
}

DEFAULT_GA_PARAMS: dict[str, Any] = {
    "tournamentK": 3,
    "pc": 0.85,
    "pm": 0.15,
    "sigmaRatio": 0.10,
    "elitismCount": 2,
    "K0": PENALTY_CONSTANTS["K0"],
    "lambda": PENALTY_CONSTANTS["lambda"],
}

LEVELS: dict[int, dict[str, Any]] = {
    1: {
        "id": 1,
        "name": "Fácil",
        "tauTam": 30.0,
        "tauBrix": 8.0,
        "tauDef": 20.0,
        "N": 40,
        "T": 30,
        "maxEvaluations": 40 * (30 + 1),  # 1,240
    },
    2: {
        "id": 2,
        "name": "Medio",
        "tauTam": 45.0,
        "tauBrix": 10.5,
        "tauDef": 10.0,
        "N": 60,
        "T": 40,
        "maxEvaluations": 60 * (40 + 1),  # 2,460
    },
    3: {
        "id": 3,
        "name": "Difícil",
        "tauTam": 60.0,
        "tauBrix": 12.5,
        "tauDef": 3.0,
        "N": 80,
        "T": 50,
        "maxEvaluations": 80 * (50 + 1),  # 4,080
    },
}


def clamp(value: float, min_val: float, max_val: float) -> float:
    """Recorta un valor escalar al intervalo cerrado [min_val, max_val]."""
    if value < min_val:
        return min_val
    if value > max_val:
        return max_val
    return value


def clamp_genes(genes: Sequence[float]) -> list[float]:
    """Recorta un vector cromosómico g = [x_tam, x_brix, x_def] a sus dominios válidos."""
    return [
        clamp(float(genes[0]), GENE_BOUNDS["tam"]["min"], GENE_BOUNDS["tam"]["max"]),
        clamp(float(genes[1]), GENE_BOUNDS["brix"]["min"], GENE_BOUNDS["brix"]["max"]),
        clamp(float(genes[2]), GENE_BOUNDS["def"]["min"], GENE_BOUNDS["def"]["max"]),
    ]


def are_genes_in_bounds(genes: Any) -> bool:
    """Verifica que los 3 genes sean finitos y estén estrictamente dentro de sus rangos válidos."""
    if not isinstance(genes, (list, tuple)) or len(genes) != 3:
        return False
    try:
        tam = float(genes[0])
        brix = float(genes[1])
        defect = float(genes[2])
    except (TypeError, ValueError):
        return False

    return (
        math.isfinite(tam)
        and math.isfinite(brix)
        and math.isfinite(defect)
        and GENE_BOUNDS["tam"]["min"] <= tam <= GENE_BOUNDS["tam"]["max"]
        and GENE_BOUNDS["brix"]["min"] <= brix <= GENE_BOUNDS["brix"]["max"]
        and GENE_BOUNDS["def"]["min"] <= defect <= GENE_BOUNDS["def"]["max"]
    )


def normalize(value: float, min_val: float, max_val: float) -> float:
    """Normaliza un valor escalar al intervalo [0, 1]."""
    return (value - min_val) / (max_val - min_val)


def compute_quality(genes: Sequence[float]) -> float:
    """
    Calcula el índice de calidad comercial Q(g) ∈ [0, 100]:
    Q = 100 * (0.35 * norm_tam + 0.45 * norm_brix + 0.20 * (1 - norm_def))
    """
    x_tam, x_brix, x_def = genes
    norm_tam = normalize(x_tam, GENE_BOUNDS["tam"]["min"], GENE_BOUNDS["tam"]["max"])
    norm_brix = normalize(x_brix, GENE_BOUNDS["brix"]["min"], GENE_BOUNDS["brix"]["max"])
    norm_def = normalize(x_def, GENE_BOUNDS["def"]["min"], GENE_BOUNDS["def"]["max"])
    return 100.0 * (0.35 * norm_tam + 0.45 * norm_brix + 0.20 * (1.0 - norm_def))


def compute_cost(q_val: float) -> float:
    """Calcula el costo respecto al óptimo ideal: C(g) = 100 - Q(g)."""
    return 100.0 - q_val


def compute_violation_details(
    genes: Sequence[float], thresholds: dict[str, Any]
) -> dict[str, float]:
    """
    Calcula las violaciones individuales por atributo y la violación normativa acumulada V(g):
    V = max(0, tau_tam - x_tam) + 4 * max(0, tau_brix - x_brix) + 3 * max(0, x_def - tau_def)
    """
    x_tam, x_brix, x_def = genes
    v_tam = max(0.0, float(thresholds["tauTam"]) - x_tam)
    v_brix = max(0.0, float(thresholds["tauBrix"]) - x_brix)
    v_def = max(0.0, x_def - float(thresholds["tauDef"]))
    v_total = v_tam + 4.0 * v_brix + 3.0 * v_def
    return {
        "vTam": v_tam,
        "vBrix": v_brix,
        "vDef": v_def,
        "V": v_total,
    }


def compute_violation(genes: Sequence[float], thresholds: dict[str, Any]) -> float:
    """Calcula únicamente la violación normativa acumulada V(g)."""
    return compute_violation_details(genes, thresholds)["V"]


def compute_fitness_standard(q_val: float, v_val: float) -> float:
    """Aptitud con penalización lineal del AG Estándar (AG-E): f_E(g) = Q(g) - V(g)."""
    return q_val - v_val


def compute_fitness_restricted(
    q_val: float,
    v_val: float,
    k0: float = PENALTY_CONSTANTS["K0"],
    lam: float = PENALTY_CONSTANTS["lambda"],
) -> float:
    """
    Aptitud con penalización cuadrática desplazada del AG-Restringido (AG-R):
    Si V == 0 -> f_R = Q
    Si V > 0  -> f_R = Q - (K0 + lambda * V^2), garantizando f_R < 0 para todo inviable.
    """
    if v_val == 0.0:
        return q_val
    return q_val - (k0 + lam * v_val * v_val)


def get_discretized_key(genes: Sequence[float]) -> str:
    """
    Clave hash discretizada para contabilizar estados únicos visitados:
    `${floor(x_tam)}_${floor(10 * x_brix)}_${floor(x_def)}`
    """
    x_tam, x_brix, x_def = genes
    return f"{math.floor(x_tam)}_{math.floor(10.0 * x_brix)}_{math.floor(x_def)}"


def _sanitize_number(
    val: Any,
    fallback: float | int,
    min_val: float,
    max_val: float,
    integer: bool = False,
) -> float | int:
    """Normaliza un parámetro numérico asegurando finitud y acotamiento a [min_val, max_val]."""
    if val == "" or val is None or isinstance(val, bool):
        return fallback
    try:
        num = float(val)
    except (TypeError, ValueError):
        return fallback
    if not math.isfinite(num):
        return fallback
    clamped = clamp(num, min_val, max_val)
    return int(math.trunc(clamped)) if integer else clamped


def resolve_config(config: int | dict[str, Any] = 1) -> dict[str, Any]:
    """
    Normaliza la configuración de un nivel permitiendo sobreescribir parámetros desde GUI o CLI.
    """
    if isinstance(config, int) and not isinstance(config, bool):
        base = LEVELS.get(config)
        if base is None:
            raise ValueError(f"Nivel inválido: {config}. Use 1, 2 o 3.")
        return {
            **DEFAULT_GA_PARAMS,
            **base,
            "level": base["id"],
        }

    if not isinstance(config, dict):
        raise ValueError("La configuración debe ser un nivel entero (1, 2, 3) o un diccionario.")

    raw_level = config.get("level", config.get("id", 1))
    try:
        level_id = int(raw_level)
    except (TypeError, ValueError):
        level_id = 1
    base = LEVELS.get(level_id, LEVELS[1])
    level_id = base["id"]

    n_pop = int(_sanitize_number(config.get("N", base["N"]), base["N"], 2, 1000, integer=True))
    t_gen = int(_sanitize_number(config.get("T", base["T"]), base["T"], 1, 1000, integer=True))
    tau_tam = float(
        _sanitize_number(
            config.get("tauTam", base["tauTam"]),
            base["tauTam"],
            GENE_BOUNDS["tam"]["min"],
            GENE_BOUNDS["tam"]["max"],
        )
    )
    tau_brix = float(
        _sanitize_number(
            config.get("tauBrix", base["tauBrix"]),
            base["tauBrix"],
            GENE_BOUNDS["brix"]["min"],
            GENE_BOUNDS["brix"]["max"],
        )
    )
    tau_def = float(
        _sanitize_number(
            config.get("tauDef", base["tauDef"]),
            base["tauDef"],
            GENE_BOUNDS["def"]["min"],
            GENE_BOUNDS["def"]["max"],
        )
    )
    pc = float(
        _sanitize_number(
            config.get("pc", DEFAULT_GA_PARAMS["pc"]),
            DEFAULT_GA_PARAMS["pc"],
            0.0,
            1.0,
        )
    )
    pm = float(
        _sanitize_number(
            config.get("pm", DEFAULT_GA_PARAMS["pm"]),
            DEFAULT_GA_PARAMS["pm"],
            0.0,
            1.0,
        )
    )
    elitism_count = int(
        _sanitize_number(
            config.get("elitismCount", DEFAULT_GA_PARAMS["elitismCount"]),
            DEFAULT_GA_PARAMS["elitismCount"],
            0,
            n_pop,
            integer=True,
        )
    )
    tournament_k = int(
        _sanitize_number(
            config.get("tournamentK", DEFAULT_GA_PARAMS["tournamentK"]),
            DEFAULT_GA_PARAMS["tournamentK"],
            2,
            20,
            integer=True,
        )
    )
    sigma_ratio = float(
        _sanitize_number(
            config.get("sigmaRatio", DEFAULT_GA_PARAMS["sigmaRatio"]),
            DEFAULT_GA_PARAMS["sigmaRatio"],
            0.001,
            1.0,
        )
    )
    k0 = float(
        _sanitize_number(
            config.get("K0", DEFAULT_GA_PARAMS["K0"]),
            DEFAULT_GA_PARAMS["K0"],
            0.0,
            10000.0,
        )
    )
    lam = float(
        _sanitize_number(
            config.get("lambda", DEFAULT_GA_PARAMS["lambda"]),
            DEFAULT_GA_PARAMS["lambda"],
            0.0,
            1000.0,
        )
    )

    return {
        **DEFAULT_GA_PARAMS,
        **base,
        **config,
        "level": level_id,
        "N": n_pop,
        "T": t_gen,
        "tauTam": tau_tam,
        "tauBrix": tau_brix,
        "tauDef": tau_def,
        "pc": pc,
        "pm": pm,
        "elitismCount": elitism_count,
        "tournamentK": tournament_k,
        "sigmaRatio": sigma_ratio,
        "K0": k0,
        "lambda": lam,
        "maxEvaluations": n_pop * (t_gen + 1),
    }


def evaluate_individual(
    raw_genes: Sequence[float], resolved_cfg: dict[str, Any]
) -> dict[str, Any]:
    """
    Evalúa por completo un vector cromosómico g = [x_tam, x_brix, x_def] (aplicando clamp de seguridad)
    y retorna un diccionario con todas sus métricas analíticas.
    """
    genes = clamp_genes(raw_genes)
    q_val = compute_quality(genes)
    c_val = compute_cost(q_val)
    viol = compute_violation_details(genes, resolved_cfg)
    v_val = viol["V"]
    feasible = v_val == 0.0
    f_e = compute_fitness_standard(q_val, v_val)
    f_r = compute_fitness_restricted(
        q_val, v_val, float(resolved_cfg["K0"]), float(resolved_cfg["lambda"])
    )
    key_hash = get_discretized_key(genes)

    return {
        "genes": genes,
        "Q": q_val,
        "C": c_val,
        "V": v_val,
        "vTam": viol["vTam"],
        "vBrix": viol["vBrix"],
        "vDef": viol["vDef"],
        "feasible": feasible,
        "fE": f_e,
        "fR": f_r,
        "hash": key_hash,
    }

/**
 * Definición formal del problema de optimización con restricciones
 * para la selección de manzana (niveles, normalización, calidad Q, violación V y aptitudes).
 */

export const GENE_BOUNDS = Object.freeze({
  tam: Object.freeze({ min: 20, max: 80, range: 60, sigma: 6.0, unit: 'mm', label: 'Calibre' }),
  brix: Object.freeze({ min: 5, max: 16, range: 11, sigma: 1.1, unit: '°Brix', label: 'Azúcares' }),
  def: Object.freeze({ min: 0, max: 30, range: 30, sigma: 3.0, unit: '%', label: 'Defecto' }),
});

export const GENE_ARRAY_BOUNDS = Object.freeze([
  GENE_BOUNDS.tam,
  GENE_BOUNDS.brix,
  GENE_BOUNDS.def,
]);

export const PENALTY_CONSTANTS = Object.freeze({
  K0: 100,
  lambda: 1.8,
});

export const DEFAULT_GA_PARAMS = Object.freeze({
  tournamentK: 3,
  pc: 0.85,
  pm: 0.15,
  sigmaRatio: 0.10,
  elitismCount: 2,
  K0: PENALTY_CONSTANTS.K0,
  lambda: PENALTY_CONSTANTS.lambda,
});

export const LEVELS = Object.freeze({
  1: Object.freeze({
    id: 1,
    name: 'Fácil',
    tauTam: 30,
    tauBrix: 8.0,
    tauDef: 20,
    N: 40,
    T: 30,
    maxEvaluations: 40 * (30 + 1), // 1,240
  }),
  2: Object.freeze({
    id: 2,
    name: 'Medio',
    tauTam: 45,
    tauBrix: 10.5,
    tauDef: 10,
    N: 60,
    T: 40,
    maxEvaluations: 60 * (40 + 1), // 2,460
  }),
  3: Object.freeze({
    id: 3,
    name: 'Difícil',
    tauTam: 60,
    tauBrix: 12.5,
    tauDef: 3,
    N: 80,
    T: 50,
    maxEvaluations: 80 * (50 + 1), // 4,080
  }),
});

/**
 * Recorta un valor escalar al intervalo cerrado [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 */
export function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Recorta un vector cromosómico g = [x_tam, x_brix, x_def] a sus dominios válidos.
 * @param {number[]} genes
 * @returns {[number, number, number]}
 */
export function clampGenes(genes) {
  return [
    clamp(genes[0], GENE_BOUNDS.tam.min, GENE_BOUNDS.tam.max),
    clamp(genes[1], GENE_BOUNDS.brix.min, GENE_BOUNDS.brix.max),
    clamp(genes[2], GENE_BOUNDS.def.min, GENE_BOUNDS.def.max),
  ];
}

/**
 * Verifica que los 3 genes estén estrictamente dentro de sus rangos válidos.
 * @param {number[]} genes
 */
export function areGenesInBounds(genes) {
  if (!Array.isArray(genes) || genes.length !== 3) return false;
  const [tam, brix, def] = genes;
  return (
    Number.isFinite(tam) &&
    Number.isFinite(brix) &&
    Number.isFinite(def) &&
    tam >= GENE_BOUNDS.tam.min &&
    tam <= GENE_BOUNDS.tam.max &&
    brix >= GENE_BOUNDS.brix.min &&
    brix <= GENE_BOUNDS.brix.max &&
    def >= GENE_BOUNDS.def.min &&
    def <= GENE_BOUNDS.def.max
  );
}

/**
 * Normaliza un valor al intervalo [0, 1].
 */
export function normalize(value, min, max) {
  return (value - min) / (max - min);
}

/**
 * Calcula el índice de calidad comercial Q(g) ∈ [0, 100].
 * Q = 100 * (0.35 * norm_tam + 0.45 * norm_brix + 0.20 * (1 - norm_def))
 * @param {number[]} genes [x_tam, x_brix, x_def]
 */
export function computeQuality(genes) {
  const [xTam, xBrix, xDef] = genes;
  const normTam = normalize(xTam, GENE_BOUNDS.tam.min, GENE_BOUNDS.tam.max);
  const normBrix = normalize(xBrix, GENE_BOUNDS.brix.min, GENE_BOUNDS.brix.max);
  const normDef = normalize(xDef, GENE_BOUNDS.def.min, GENE_BOUNDS.def.max);
  return 100 * (0.35 * normTam + 0.45 * normBrix + 0.20 * (1 - normDef));
}

/**
 * Calcula el costo respecto al óptimo ideal: C(g) = 100 - Q(g).
 * @param {number} Q Calidad comercial Q(g)
 */
export function computeCost(Q) {
  return 100 - Q;
}

/**
 * Calcula las violaciones individuales por atributo y la violación normativa acumulada V(g):
 * V = max(0, tau_tam - x_tam) + 4 * max(0, tau_brix - x_brix) + 3 * max(0, x_def - tau_def)
 * @param {number[]} genes [x_tam, x_brix, x_def]
 * @param {{ tauTam: number, tauBrix: number, tauDef: number }} thresholds
 */
export function computeViolationDetails(genes, thresholds) {
  const [xTam, xBrix, xDef] = genes;
  const vTam = Math.max(0, thresholds.tauTam - xTam);
  const vBrix = Math.max(0, thresholds.tauBrix - xBrix);
  const vDef = Math.max(0, xDef - thresholds.tauDef);
  const V = vTam + 4 * vBrix + 3 * vDef;
  return { vTam, vBrix, vDef, V };
}

/**
 * Calcula únicamente la violación acumulada V(g).
 */
export function computeViolation(genes, thresholds) {
  return computeViolationDetails(genes, thresholds).V;
}

/**
 * Aptitud con penalización lineal del AG Estándar (AG-E):
 * f_E(g) = Q(g) - V(g)
 */
export function computeFitnessStandard(Q, V) {
  return Q - V;
}

/**
 * Aptitud con penalización cuadrática desplazada del AG-Restringido (AG-R):
 * Si V === 0 -> f_R = Q
 * Si V > 0   -> f_R = Q - (K0 + lambda * V^2), garantizando f_R < 0 para todo inviable.
 */
export function computeFitnessRestricted(
  Q,
  V,
  K0 = PENALTY_CONSTANTS.K0,
  lambda = PENALTY_CONSTANTS.lambda
) {
  if (V === 0) return Q;
  return Q - (K0 + lambda * V * V);
}

/**
 * Clave hash discretizada para contabilizar estados únicos visitados:
 * `${Math.floor(x_tam)}_${Math.floor(10 * x_brix)}_${Math.floor(x_def)}`
 * @param {number[]} genes [x_tam, x_brix, x_def]
 */
export function getDiscretizedKey(genes) {
  const [xTam, xBrix, xDef] = genes;
  return `${Math.floor(xTam)}_${Math.floor(10 * xBrix)}_${Math.floor(xDef)}`;
}

/**
 * Normaliza un parámetro numérico asegurando finitud y acotamiento a [min, max].
 */
function sanitizeNumber(val, fallback, min, max, integer = false) {
  if (val === '' || val === null || val === undefined) return fallback;
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = clamp(num, min, max);
  return integer ? Math.trunc(clamped) : clamped;
}

/**
 * Normaliza la configuración de un nivel permitiendo sobreescribir parámetros desde la GUI o CLI.
 * @param {number|object} config Nivel numérico (1, 2, 3) u objeto de configuración
 */
export function resolveConfig(config = 1) {
  if (typeof config === 'number') {
    const base = LEVELS[config];
    if (!base) {
      throw new Error(`Nivel inválido: ${config}. Use 1, 2 o 3.`);
    }
    return {
      ...DEFAULT_GA_PARAMS,
      ...base,
      level: base.id,
    };
  }

  const levelId = config.level ?? config.id ?? 1;
  const base = LEVELS[levelId] ?? LEVELS[1];
  const N = sanitizeNumber(config.N ?? base.N, base.N, 2, 1000, true);
  const T = sanitizeNumber(config.T ?? base.T, base.T, 1, 1000, true);
  const tauTam = sanitizeNumber(
    config.tauTam ?? base.tauTam,
    base.tauTam,
    GENE_BOUNDS.tam.min,
    GENE_BOUNDS.tam.max
  );
  const tauBrix = sanitizeNumber(
    config.tauBrix ?? base.tauBrix,
    base.tauBrix,
    GENE_BOUNDS.brix.min,
    GENE_BOUNDS.brix.max
  );
  const tauDef = sanitizeNumber(
    config.tauDef ?? base.tauDef,
    base.tauDef,
    GENE_BOUNDS.def.min,
    GENE_BOUNDS.def.max
  );
  const pc = sanitizeNumber(config.pc ?? DEFAULT_GA_PARAMS.pc, DEFAULT_GA_PARAMS.pc, 0, 1);
  const pm = sanitizeNumber(config.pm ?? DEFAULT_GA_PARAMS.pm, DEFAULT_GA_PARAMS.pm, 0, 1);
  const elitismCount = sanitizeNumber(
    config.elitismCount ?? DEFAULT_GA_PARAMS.elitismCount,
    DEFAULT_GA_PARAMS.elitismCount,
    0,
    N,
    true
  );

  return {
    ...DEFAULT_GA_PARAMS,
    ...base,
    ...config,
    level: levelId,
    N,
    T,
    tauTam,
    tauBrix,
    tauDef,
    pc,
    pm,
    elitismCount,
    maxEvaluations: N * (T + 1),
  };
}

/**
 * Evalúa por completo un vector cromosómico g = [x_tam, x_brix, x_def] (aplicando clamp de seguridad)
 * y retorna un individuo inmutable con todas sus métricas.
 * @param {number[]} rawGenes
 * @param {object} resolvedCfg Configuración resuelta con resolveConfig
 */
export function evaluateIndividual(rawGenes, resolvedCfg) {
  const genes = clampGenes(rawGenes);
  const Q = computeQuality(genes);
  const C = computeCost(Q);
  const { vTam, vBrix, vDef, V } = computeViolationDetails(genes, resolvedCfg);
  const feasible = V === 0;
  const fE = computeFitnessStandard(Q, V);
  const fR = computeFitnessRestricted(Q, V, resolvedCfg.K0, resolvedCfg.lambda);
  const hash = getDiscretizedKey(genes);

  return {
    genes,
    Q,
    C,
    V,
    vTam,
    vBrix,
    vDef,
    feasible,
    fE,
    fR,
    hash,
  };
}

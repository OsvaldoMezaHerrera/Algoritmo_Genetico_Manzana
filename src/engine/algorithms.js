/**
 * Motor algorítmico puro (sin dependencias de React, DOM ni Canvas).
 * Implementa Búsqueda Aleatoria (BA), AG Estándar (AG-E) y AG-Restringido (AG-R)
 * con firma uniforme y cronometría aislada mediante performance.now().
 */

import { createRNG } from './rng.js';
import {
  GENE_BOUNDS,
  GENE_ARRAY_BOUNDS,
  clamp,
  resolveConfig,
  evaluateIndividual,
} from './problem.js';

export const ALGORITHMS = Object.freeze({
  BA: Object.freeze({
    id: 'BA',
    shortName: 'BA',
    name: 'Búsqueda Aleatoria',
  }),
  'AG-E': Object.freeze({
    id: 'AG-E',
    shortName: 'AG-E',
    name: 'AG Estándar (Penalización Lineal)',
  }),
  'AG-R': Object.freeze({
    id: 'AG-R',
    shortName: 'AG-R',
    name: 'AG-Restringido (Propuesta)',
  }),
});

/**
 * Genera un vector cromosómico aleatorio uniforme dentro del espacio de búsqueda.
 */
function sampleUniformGenes(rng) {
  return [
    rng.nextRange(GENE_BOUNDS.tam.min, GENE_BOUNDS.tam.max),
    rng.nextRange(GENE_BOUNDS.brix.min, GENE_BOUNDS.brix.max),
    rng.nextRange(GENE_BOUNDS.def.min, GENE_BOUNDS.def.max),
  ];
}

/**
 * Determina si dos cromosomas continuos son distintos (evita clones en el elitismo).
 */
function areGenesDistinct(gA, gB, eps = 1e-9) {
  return (
    Math.abs(gA[0] - gB[0]) > eps ||
    Math.abs(gA[1] - gB[1]) > eps ||
    Math.abs(gA[2] - gB[2]) > eps
  );
}

/**
 * Selección por torneo determinista de tamaño k sobre la propiedad de aptitud indicada.
 * @param {object[]} population Población actual
 * @param {number} k Tamaño del torneo (por defecto 3)
 * @param {'fE'|'fR'} fitnessKey Métrica de aptitud a maximizar
 * @param {object} rng Instancia Mulberry32
 */
export function tournamentSelect(population, k, fitnessKey, rng) {
  const popLen = population.length;
  let winner = population[rng.nextInt(popLen)];
  for (let i = 1; i < k; i += 1) {
    const contender = population[rng.nextInt(popLen)];
    if (contender[fitnessKey] > winner[fitnessKey]) {
      winner = contender;
    }
  }
  return winner;
}

/**
 * Cruce de un punto con probabilidad p_c entre los 2 cortes posibles de un cromosoma de 3 genes.
 * Si no ocurre cruce, clona íntegramente a padre1.
 */
export function crossoverOnePoint(genes1, genes2, pc, rng) {
  if (rng.next() < pc) {
    const cut = rng.nextInt(2) + 1; // Corte en posición 1 o 2
    if (cut === 1) {
      return [genes1[0], genes2[1], genes2[2]];
    }
    return [genes1[0], genes1[1], genes2[2]];
  }
  return [genes1[0], genes1[1], genes1[2]];
}

/**
 * Mutación gaussiana independiente por gen con probabilidad p_m y desviación sigma_j,
 * aplicando recorte (clamp) inmediato a los límites del dominio.
 */
export function mutateGaussian(genes, pm, sigmas, rng) {
  const nextGenes = [genes[0], genes[1], genes[2]];
  for (let j = 0; j < 3; j += 1) {
    if (rng.next() < pm) {
      const bounds = GENE_ARRAY_BOUNDS[j];
      const mutated = nextGenes[j] + rng.nextGaussian(0, sigmas[j]);
      nextGenes[j] = clamp(mutated, bounds.min, bounds.max);
    }
  }
  return nextGenes;
}

/**
 * Extrae hasta k_e mejores individuos factibles (V === 0) distintos ordenados por Q descendente.
 */
export function extractFeasibleElites(population, elitismCount) {
  if (elitismCount <= 0) return [];
  const feasibles = [];
  for (let i = 0; i < population.length; i += 1) {
    if (population[i].feasible) {
      feasibles.push(population[i]);
    }
  }
  if (feasibles.length === 0) return [];

  feasibles.sort((a, b) => b.Q - a.Q);

  const elites = [feasibles[0]];
  for (let i = 1; i < feasibles.length && elites.length < elitismCount; i += 1) {
    const candidate = feasibles[i];
    let distinct = true;
    for (let e = 0; e < elites.length; e += 1) {
      if (!areGenesDistinct(candidate.genes, elites[e].genes)) {
        distinct = false;
        break;
      }
    }
    if (distinct) {
      elites.push(candidate);
    }
  }
  return elites;
}

/**
 * Calcula estadísticas agregadas de factibilidad y violación sobre un conjunto de individuos.
 */
function summarizePopulation(individuals) {
  const count = individuals.length;
  if (count === 0) {
    return {
      totalCount: 0,
      feasibleCount: 0,
      feasiblePct: 0,
      meanViolTam: 0,
      meanViolBrix: 0,
      meanViolDef: 0,
      meanV: 0,
      meanQ: 0,
    };
  }

  let feasibleCount = 0;
  let sumVTam = 0;
  let sumVBrix = 0;
  let sumVDef = 0;
  let sumV = 0;
  let sumQ = 0;

  for (let i = 0; i < count; i += 1) {
    const ind = individuals[i];
    if (ind.feasible) feasibleCount += 1;
    sumVTam += ind.vTam;
    sumVBrix += ind.vBrix;
    sumVDef += ind.vDef;
    sumV += ind.V;
    sumQ += ind.Q;
  }

  return {
    totalCount: count,
    feasibleCount,
    feasiblePct: (feasibleCount / count) * 100,
    meanViolTam: sumVTam / count,
    meanViolBrix: sumVBrix / count,
    meanViolDef: sumVDef / count,
    meanV: sumV / count,
    meanQ: sumQ / count,
  };
}

/**
 * 1. Búsqueda Aleatoria (BA):
 * Genera N * (T + 1) muestras uniformes independientes y conserva el mejor factible (si existe).
 * Estructura las muestras en T + 1 bloques de tamaño N para compatibilidad paso a paso con la GUI.
 *
 * @param {number|object} config Nivel (1, 2, 3) u objeto de configuración
 * @param {number} seed Semilla entera para Mulberry32
 */
export function runRandomSearch(config, seed = 1) {
  const cfg = resolveConfig(config);
  const recordHistory = cfg.recordHistory !== false;
  const { N, T } = cfg;

  const tStart = performance.now();

  const rng = createRNG(seed);
  const visited = new Set();
  const history = [];
  const convergence = [];

  let bestFeasible = null;
  let bestInfeasible = null;
  let evaluations = 0;

  let totalFeasibleCount = 0;
  let sumVTam = 0;
  let sumVBrix = 0;
  let sumVDef = 0;
  let sumV = 0;
  let sumQ = 0;

  for (let gen = 0; gen <= T; gen += 1) {
    const batch = recordHistory ? [] : null;
    let batchFeasible = 0;

    for (let i = 0; i < N; i += 1) {
      const genes = sampleUniformGenes(rng);
      const ind = evaluateIndividual(genes, cfg);
      evaluations += 1;
      visited.add(ind.hash);

      if (ind.feasible) {
        totalFeasibleCount += 1;
        batchFeasible += 1;
        if (bestFeasible === null || ind.Q > bestFeasible.Q) {
          bestFeasible = ind;
        }
      } else if (
        bestInfeasible === null ||
        ind.V < bestInfeasible.V ||
        (ind.V === bestInfeasible.V && ind.Q > bestInfeasible.Q)
      ) {
        bestInfeasible = ind;
      }

      sumVTam += ind.vTam;
      sumVBrix += ind.vBrix;
      sumVDef += ind.vDef;
      sumV += ind.V;
      sumQ += ind.Q;

      if (recordHistory) {
        batch.push(ind);
      }
    }

    const currentBest = bestFeasible ?? bestInfeasible;
    convergence.push({
      gen,
      bestQ: bestFeasible ? bestFeasible.Q : null,
      bestC: bestFeasible ? bestFeasible.C : null,
      bestV: currentBest ? currentBest.V : null,
      feasiblePct: (batchFeasible / N) * 100,
      uniqueStates: visited.size,
    });

    if (recordHistory) {
      history.push({
        gen,
        population: batch,
        elites: bestFeasible ? [bestFeasible] : [],
        best: currentBest,
        bestFeasible,
        uniqueStates: visited.size,
        feasibleCount: batchFeasible,
      });
    }
  }

  const best = bestFeasible ?? bestInfeasible;
  const uniqueStates = visited.size;

  const tEnd = performance.now();
  const tAlgMs = tEnd - tStart;

  const finalStats = {
    totalCount: evaluations,
    feasibleCount: totalFeasibleCount,
    feasiblePct: evaluations > 0 ? (totalFeasibleCount / evaluations) * 100 : 0,
    meanViolTam: evaluations > 0 ? sumVTam / evaluations : 0,
    meanViolBrix: evaluations > 0 ? sumVBrix / evaluations : 0,
    meanViolDef: evaluations > 0 ? sumVDef / evaluations : 0,
    meanV: evaluations > 0 ? sumV / evaluations : 0,
    meanQ: evaluations > 0 ? sumQ / evaluations : 0,
  };

  return {
    algorithm: 'BA',
    level: cfg.level,
    seed,
    best,
    bestFeasible,
    validRun: Boolean(best && best.feasible),
    uniqueStates,
    evaluations,
    tAlgMs,
    history,
    convergence,
    finalStats,
  };
}

/**
 * Núcleo compartido para AG-E y AG-R parametrizado por función de aptitud y elitismo factible.
 */
function runEvolutionarySearch(config, seed, mode) {
  const cfg = resolveConfig(config);
  const recordHistory = cfg.recordHistory !== false;
  const { N, T, tournamentK, pc, pm, sigmaRatio } = cfg;
  const isRestricted = mode === 'AG-R';
  const fitnessKey = isRestricted ? 'fR' : 'fE';
  const elitismCount = isRestricted ? cfg.elitismCount : 0;

  const sigmas = [
    GENE_BOUNDS.tam.range * sigmaRatio,
    GENE_BOUNDS.brix.range * sigmaRatio,
    GENE_BOUNDS.def.range * sigmaRatio,
  ];

  const tStart = performance.now();

  const rng = createRNG(seed);
  const visited = new Set();
  const history = [];
  const convergence = [];

  let best = null;
  let bestFeasible = null;
  let evaluations = 0;

  // Generación inicial t = 0
  let population = [];
  let genFeasibleCount = 0;

  for (let i = 0; i < N; i += 1) {
    const genes = sampleUniformGenes(rng);
    const ind = evaluateIndividual(genes, cfg);
    evaluations += 1;
    visited.add(ind.hash);
    population.push(ind);

    if (best === null || ind[fitnessKey] > best[fitnessKey]) {
      best = ind;
    }
    if (ind.feasible) {
      genFeasibleCount += 1;
      if (bestFeasible === null || ind.Q > bestFeasible.Q) {
        bestFeasible = ind;
      }
    }
  }

  const initialElites = isRestricted ? extractFeasibleElites(population, elitismCount) : [];

  convergence.push({
    gen: 0,
    bestQ: bestFeasible ? bestFeasible.Q : null,
    bestC: bestFeasible ? bestFeasible.C : null,
    bestV: best ? best.V : null,
    bestFitness: best ? best[fitnessKey] : null,
    feasiblePct: (genFeasibleCount / N) * 100,
    uniqueStates: visited.size,
  });

  if (recordHistory) {
    history.push({
      gen: 0,
      population,
      elites: initialElites,
      best,
      bestFeasible,
      uniqueStates: visited.size,
      feasibleCount: genFeasibleCount,
    });
  }

  // Ciclo generacional t = 1 .. T
  for (let gen = 1; gen <= T; gen += 1) {
    const nextPopulation = [];
    let currentGenFeasible = 0;

    if (isRestricted && elitismCount > 0) {
      const elites = extractFeasibleElites(population, elitismCount);
      for (let e = 0; e < elites.length; e += 1) {
        nextPopulation.push(elites[e]);
        currentGenFeasible += 1;
      }
    }

    while (nextPopulation.length < N) {
      const parent1 = tournamentSelect(population, tournamentK, fitnessKey, rng);
      const parent2 = tournamentSelect(population, tournamentK, fitnessKey, rng);
      const crossedGenes = crossoverOnePoint(parent1.genes, parent2.genes, pc, rng);
      const mutatedGenes = mutateGaussian(crossedGenes, pm, sigmas, rng);

      const child = evaluateIndividual(mutatedGenes, cfg);
      evaluations += 1;
      visited.add(child.hash);
      nextPopulation.push(child);

      if (child[fitnessKey] > best[fitnessKey]) {
        best = child;
      }
      if (child.feasible) {
        currentGenFeasible += 1;
        if (bestFeasible === null || child.Q > bestFeasible.Q) {
          bestFeasible = child;
        }
      }
    }

    population = nextPopulation;
    const genElites = isRestricted ? extractFeasibleElites(population, elitismCount) : [];

    convergence.push({
      gen,
      bestQ: bestFeasible ? bestFeasible.Q : null,
      bestC: bestFeasible ? bestFeasible.C : null,
      bestV: best ? best.V : null,
      bestFitness: best ? best[fitnessKey] : null,
      feasiblePct: (currentGenFeasible / N) * 100,
      uniqueStates: visited.size,
    });

    if (recordHistory) {
      history.push({
        gen,
        population,
        elites: genElites,
        best,
        bestFeasible,
        uniqueStates: visited.size,
        feasibleCount: currentGenFeasible,
      });
    }
  }

  const uniqueStates = visited.size;

  const tEnd = performance.now();
  const tAlgMs = tEnd - tStart;

  const finalStats = summarizePopulation(population);

  return {
    algorithm: mode,
    level: cfg.level,
    seed,
    best,
    bestFeasible,
    validRun: Boolean(best && best.feasible),
    uniqueStates,
    evaluations,
    tAlgMs,
    history,
    convergence,
    finalStats,
  };
}

/**
 * 2. AG Estándar (AG-E):
 * Penalización lineal f_E = Q - V, sin elitismo, archivo externo del mejor global para reporte.
 */
export function runStandardGA(config, seed = 1) {
  return runEvolutionarySearch(config, seed, 'AG-E');
}

/**
 * 3. AG-Restringido (AG-R, Propuesta):
 * Penalización cuadrática desplazada f_R (inviables < 0) + elitismo factible de hasta k_e = 2 distintos.
 */
export function runRestrictedGA(config, seed = 1) {
  return runEvolutionarySearch(config, seed, 'AG-R');
}

/**
 * Despachador uniforme por identificador de algoritmo ('BA', 'AG-E', 'AG-R').
 */
export function runAlgorithm(algorithmId, config, seed = 1) {
  switch (algorithmId) {
    case 'BA':
      return runRandomSearch(config, seed);
    case 'AG-E':
      return runStandardGA(config, seed);
    case 'AG-R':
      return runRestrictedGA(config, seed);
    default:
      throw new Error(`Algoritmo desconocido: ${algorithmId}. Use 'BA', 'AG-E' o 'AG-R'.`);
  }
}

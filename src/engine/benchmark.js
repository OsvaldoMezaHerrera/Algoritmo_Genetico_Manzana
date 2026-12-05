/**
 * Protocolo de verificación unitaria y benchmark experimental reproducible (270 corridas).
 * Módulo universal compatible tanto con Node.js CLI como con el navegador (sin dependencias de fs/DOM).
 */

import {
  LEVELS,
  areGenesInBounds,
  clampGenes,
  resolveConfig,
  evaluateIndividual,
} from './problem.js';
import { ALGORITHMS, runAlgorithm } from './algorithms.js';

export const BENCHMARK_SEEDS = Object.freeze(
  Array.from({ length: 30 }, (_, idx) => idx + 1)
);

export const LEVEL_IDS = Object.freeze([1, 2, 3]);
export const ALGORITHM_IDS = Object.freeze(['BA', 'AG-E', 'AG-R']);

/**
 * Calcula media aritmética (μ) y desviación estándar muestral (σ, con n - 1 grados de libertad).
 * @param {number[]} values Arreglo numérico
 */
export function computeMeanStd(values) {
  const n = values.length;
  if (n === 0) {
    return { mean: null, std: null, min: null, max: null, n: 0 };
  }

  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (let i = 0; i < n; i += 1) {
    const v = values[i];
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / n;

  if (n === 1) {
    return { mean, std: 0, min, max, n: 1 };
  }

  let sqDiffSum = 0;
  for (let i = 0; i < n; i += 1) {
    const diff = values[i] - mean;
    sqDiffSum += diff * diff;
  }
  const variance = sqDiffSum / (n - 1);
  const std = Math.sqrt(variance);

  return { mean, std, min, max, n };
}

/**
 * Ejecuta las 3 comprobaciones obligatorias del protocolo experimental:
 * 1. Determinismo: misma semilla produce exactamente el mismo resultado (salvo tiempo).
 * 2. Dominio: ningún gen sale de sus límites [20,80], [5,16], [0,30].
 * 3. Caso manual Nivel 3 con g = [75, 11.5, 2]: Q ≈ 77.34, V = 4, f_E ≈ 73.34, f_R ≈ -51.46.
 */
export function runVerificationTests() {
  const checks = [];

  // Prueba 1: Reproducibilidad determinista por semilla
  let determinismPassed = true;
  const determinismDetails = [];

  for (const algId of ALGORITHM_IDS) {
    const r1 = runAlgorithm(algId, { level: 3, recordHistory: false }, 17);
    const r2 = runAlgorithm(algId, { level: 3, recordHistory: false }, 17);

    const sameGenes =
      r1.best.genes[0] === r2.best.genes[0] &&
      r1.best.genes[1] === r2.best.genes[1] &&
      r1.best.genes[2] === r2.best.genes[2];
    const sameMetrics =
      r1.best.Q === r2.best.Q &&
      r1.best.V === r2.best.V &&
      r1.uniqueStates === r2.uniqueStates &&
      r1.evaluations === r2.evaluations &&
      r1.finalStats.feasiblePct === r2.finalStats.feasiblePct;

    if (!sameGenes || !sameMetrics) {
      determinismPassed = false;
    }
    determinismDetails.push(
      `${algId}(seed=17): Q=${r1.best.Q.toFixed(4)}, estados=${r1.uniqueStates}`
    );
  }

  checks.push({
    id: 'determinismo_semilla',
    name: 'Misma semilla produce idéntico resultado',
    passed: determinismPassed,
    detail: determinismDetails.join(' | '),
  });

  // Prueba 2: Respeto estricto de los límites de cada gen en todas las generaciones y clamp extremo
  let boundsPassed = true;
  let inspectedIndividuals = 0;

  const clampedLow = clampGenes([-10, -5, -3]);
  const clampedHigh = clampGenes([150, 40, 99]);
  if (!areGenesInBounds(clampedLow) || !areGenesInBounds(clampedHigh)) {
    boundsPassed = false;
  }

  for (const levelId of LEVEL_IDS) {
    for (const algId of ALGORITHM_IDS) {
      const run = runAlgorithm(algId, { level: levelId, recordHistory: true }, 9);
      for (const step of run.history) {
        for (const ind of step.population) {
          inspectedIndividuals += 1;
          if (!areGenesInBounds(ind.genes)) {
            boundsPassed = false;
          }
        }
      }
    }
  }

  checks.push({
    id: 'limites_genes',
    name: 'Genes dentro de rango [20,80], [5,16], [0,30]',
    passed: boundsPassed,
    detail: `${inspectedIndividuals} individuos verificados en historial completo + pruebas de borde`,
  });

  // Prueba 3: Caso manual Nivel 3 con g = [75, 11.5, 2]
  const lvl3Cfg = resolveConfig(3);
  const manualInd = evaluateIndividual([75, 11.5, 2], lvl3Cfg);
  const expectedQ = 100 * (0.35 * (55 / 60) + 0.45 * (6.5 / 11) + 0.2 * (28 / 30)); // 77.340909...
  const expectedV = 4;
  const expectedFE = expectedQ - expectedV; // 73.340909...
  const expectedFR = expectedQ - (100 + 1.8 * 16); // -51.459090...

  const manualPassed =
    Math.abs(manualInd.Q - expectedQ) < 1e-9 &&
    Math.abs(manualInd.Q - 77.34) < 0.01 &&
    Math.abs(manualInd.V - expectedV) < 1e-9 &&
    Math.abs(manualInd.fE - expectedFE) < 1e-9 &&
    Math.abs(manualInd.fE - 73.34) < 0.01 &&
    Math.abs(manualInd.fR - expectedFR) < 1e-9 &&
    Math.abs(manualInd.fR - -51.46) < 0.01 &&
    manualInd.hash === '75_115_2';

  checks.push({
    id: 'caso_manual_nivel_3',
    name: 'Caso manual Nivel 3 g=[75, 11.5, 2]',
    passed: manualPassed,
    detail: `Q=${manualInd.Q.toFixed(2)} (esp. 77.34), C=${manualInd.C.toFixed(2)}, V=${manualInd.V} (esp. 4), f_E=${manualInd.fE.toFixed(2)} (esp. 73.34), f_R=${manualInd.fR.toFixed(2)} (esp. -51.46), hash=${manualInd.hash}`,
    values: {
      Q: manualInd.Q,
      C: manualInd.C,
      V: manualInd.V,
      fE: manualInd.fE,
      fR: manualInd.fR,
      hash: manualInd.hash,
    },
  });

  const allPassed = checks.every((c) => c.passed);

  return {
    allPassed,
    checks,
  };
}

/**
 * Ejecuta el protocolo completo de 270 corridas (3 niveles × 3 algoritmos × 30 semillas)
 * y calcula media (μ) y desviación estándar muestral (σ) para las Tablas III y IV y gráficas.
 *
 * @param {{ seeds?: number[], onProgress?: (completed: number, total: number) => void }} options
 */
export function runFullBenchmark(options = {}) {
  const seeds = options.seeds ?? BENCHMARK_SEEDS;
  const onProgress = options.onProgress ?? null;
  const totalRuns = LEVEL_IDS.length * ALGORITHM_IDS.length * seeds.length;

  const tBenchStart = performance.now();
  const cells = [];
  const runs = [];
  let completed = 0;

  // Calentamiento ligero de JIT para estabilizar cronometría inicial
  for (const algId of ALGORITHM_IDS) {
    runAlgorithm(algId, { level: 1, recordHistory: false }, 999);
  }

  for (const levelId of LEVEL_IDS) {
    const levelMeta = LEVELS[levelId];

    for (const algId of ALGORITHM_IDS) {
      const cellRuns = [];

      for (const seed of seeds) {
        const res = runAlgorithm(
          algId,
          { level: levelId, recordHistory: false },
          seed
        );
        cellRuns.push(res);

        runs.push({
          level: levelId,
          algorithm: algId,
          seed,
          validRun: res.validRun,
          tAlgMs: res.tAlgMs,
          uniqueStates: res.uniqueStates,
          evaluations: res.evaluations,
          bestGenes: res.best ? res.best.genes : null,
          bestQ: res.best ? res.best.Q : null,
          bestC: res.best ? res.best.C : null,
          bestV: res.best ? res.best.V : null,
          bestFeasibleQ: res.bestFeasible ? res.bestFeasible.Q : null,
          feasiblePct: res.finalStats.feasiblePct,
          meanViolTam: res.finalStats.meanViolTam,
          meanViolBrix: res.finalStats.meanViolBrix,
          meanViolDef: res.finalStats.meanViolDef,
          meanV: res.finalStats.meanV,
        });

        completed += 1;
        if (onProgress) {
          onProgress(completed, totalRuns);
        }
      }

      const validRuns = cellRuns.filter((r) => r.validRun);
      const validRunsCount = validRuns.length;
      const validRunsPct = (validRunsCount / seeds.length) * 100;

      const tAlgStats = computeMeanStd(cellRuns.map((r) => r.tAlgMs));
      const uniqueStatesStats = computeMeanStd(cellRuns.map((r) => r.uniqueStates));
      const bestQValidStats = computeMeanStd(validRuns.map((r) => r.best.Q));
      const bestCValidStats = computeMeanStd(validRuns.map((r) => r.best.C));

      const feasiblePctStats = computeMeanStd(
        cellRuns.map((r) => r.finalStats.feasiblePct)
      );
      const violTamStats = computeMeanStd(
        cellRuns.map((r) => r.finalStats.meanViolTam)
      );
      const violBrixStats = computeMeanStd(
        cellRuns.map((r) => r.finalStats.meanViolBrix)
      );
      const violDefStats = computeMeanStd(
        cellRuns.map((r) => r.finalStats.meanViolDef)
      );

      // Curva media de convergencia por generación (0..T) sobre las 30 semillas
      const numSteps = levelMeta.T + 1;
      const convergenceCurve = [];
      for (let g = 0; g < numSteps; g += 1) {
        const genQs = [];
        const genFeasPcts = [];
        for (let r = 0; r < cellRuns.length; r += 1) {
          const step = cellRuns[r].convergence[g];
          if (step.bestQ !== null) {
            genQs.push(step.bestQ);
          }
          genFeasPcts.push(step.feasiblePct);
        }
        const qStat = computeMeanStd(genQs);
        const fStat = computeMeanStd(genFeasPcts);
        convergenceCurve.push({
          gen: g,
          meanBestQ: qStat.mean,
          stdBestQ: qStat.std,
          validCountAtGen: qStat.n,
          meanFeasiblePct: fStat.mean,
          stdFeasiblePct: fStat.std,
        });
      }

      cells.push({
        level: levelId,
        levelName: levelMeta.name,
        algorithm: algId,
        algorithmName: ALGORITHMS[algId].name,
        totalRuns: seeds.length,
        validRunsCount,
        validRunsPct,
        tableIII: {
          tAlgMs: tAlgStats,
          uniqueStates: uniqueStatesStats,
          bestQValid: bestQValidStats,
          costCValid: bestCValidStats,
        },
        tableIV: {
          validRunsPct,
          validRunsCount,
          feasiblePct: feasiblePctStats,
          violTamMm: violTamStats,
          violBrix: violBrixStats,
          violDefPct: violDefStats,
        },
        convergenceCurve,
      });
    }
  }

  const totalBenchMs = performance.now() - tBenchStart;

  return {
    protocol: {
      totalRuns,
      levels: LEVEL_IDS,
      algorithms: ALGORITHM_IDS,
      seedRange: [seeds[0], seeds[seeds.length - 1]],
      seedsCount: seeds.length,
      totalBenchMs,
    },
    cells,
    runs,
  };
}

/**
 * Formatea un par media ± desviación estándar muestral con precisión fija.
 */
function fmtMeanStd(stat, decimals = 2) {
  if (!stat || stat.mean === null || stat.n === 0) {
    return 'N/A';
  }
  return `${stat.mean.toFixed(decimals)} ± ${stat.std.toFixed(decimals)}`;
}

/**
 * Genera las Tablas III y IV formateadas en Markdown listas para consola o reporte IEEE.
 */
export function formatMarkdownTables(benchmarkData) {
  const linesIII = [
    '### Tabla III. Desempeño de búsqueda y calidad comercial (30 corridas por celda, μ ± σ)',
    '',
    '| Nivel | Algoritmo | t_alg (ms) | Estados únicos | Q mejor (válidas) | Costo C = 100 - Q |',
    '| :---: | :--- | :---: | :---: | :---: | :---: |',
  ];

  const linesIV = [
    '### Tabla IV. Cumplimiento normativo y violaciones medias (30 corridas por celda, μ ± σ)',
    '',
    '| Nivel | Algoritmo | Corridas válidas (%) | Individuos factibles (%) | Violación calibre (mm) | Violación defecto (%) |',
    '| :---: | :--- | :---: | :---: | :---: | :---: |',
  ];

  for (const cell of benchmarkData.cells) {
    const lvlLabel = `${cell.level} (${cell.levelName})`;
    const t3 = cell.tableIII;
    const t4 = cell.tableIV;

    linesIII.push(
      `| ${lvlLabel} | **${cell.algorithm}** | ${fmtMeanStd(t3.tAlgMs, 3)} | ${fmtMeanStd(
        t3.uniqueStates,
        1
      )} | ${fmtMeanStd(t3.bestQValid, 2)} | ${fmtMeanStd(t3.costCValid, 2)} |`
    );

    linesIV.push(
      `| ${lvlLabel} | **${cell.algorithm}** | ${t4.validRunsPct.toFixed(1)}% (${
        t4.validRunsCount
      }/${cell.totalRuns}) | ${fmtMeanStd(t4.feasiblePct, 2)} | ${fmtMeanStd(
        t4.violTamMm,
        2
      )} | ${fmtMeanStd(t4.violDefPct, 2)} |`
    );
  }

  return {
    tableIII: linesIII.join('\n'),
    tableIV: linesIV.join('\n'),
    combined: `${linesIII.join('\n')}\n\n${linesIV.join('\n')}`,
  };
}

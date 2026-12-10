/**
 * Cliente HTTP ligero hacia el motor algorítmico en Python 3 (/api/*),
 * con respaldo transparente hacia el motor local en JavaScript únicamente
 * cuando el servidor Python no responde.
 */

import { runAlgorithm } from './algorithms.js';
import { runVerificationTests, runFullBenchmark } from './benchmark.js';

/**
 * Verifica si el servidor HTTP en Python 3 está disponible.
 * @returns {Promise<{ connected: boolean, engine: string | null }>}
 */
export async function checkPythonEngineHealth() {
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      return { connected: false, engine: null };
    }
    const data = await response.json();
    if (data && data.status === 'ok') {
      return { connected: true, engine: data.engine || 'Python 3' };
    }
    return { connected: false, engine: null };
  } catch {
    return { connected: false, engine: null };
  }
}

/**
 * Solicita una corrida aislada al backend en Python 3 (POST /api/run).
 * Si el servidor Python no responde, ejecuta el respaldo local en JS.
 *
 * @param {string} algorithmId 'BA' | 'AG-E' | 'AG-R'
 * @param {object} config Configuración resuelta del nivel y parámetros
 * @param {number} seed Semilla entera en [1, 30]
 * @returns {Promise<{ result: object, usedPython: boolean }>}
 */
export async function executeAlgorithmRun(algorithmId, config, seed) {
  try {
    const response = await fetch('/api/run', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ algorithmId, config, seed }),
    });

    if (response.ok) {
      const result = await response.json();
      if (result && Array.isArray(result.history)) {
        return { result, usedPython: true };
      }
    }
  } catch {
    // El servidor Python no respondió; se activa el respaldo local en JS.
  }

  const fallbackResult = runAlgorithm(algorithmId, config, seed);
  return { result: fallbackResult, usedPython: false };
}

/**
 * Solicita las 3 pruebas de verificación y las 270 corridas al backend en Python 3 (POST /api/benchmark).
 * Si el servidor Python no responde, ejecuta el protocolo en el motor local de respaldo en JS.
 *
 * @returns {Promise<{ verification: object, benchmarkData: object, usedPython: boolean }>}
 */
export async function executeBenchmarkSuite() {
  try {
    const response = await fetch('/api/benchmark', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({}),
    });

    if (response.ok) {
      const payload = await response.json();
      if (
        payload &&
        payload.verification &&
        payload.benchmarkData &&
        Array.isArray(payload.benchmarkData.cells)
      ) {
        return {
          verification: payload.verification,
          benchmarkData: payload.benchmarkData,
          usedPython: true,
        };
      }
    }
  } catch {
    // El servidor Python no respondió; se activa el respaldo local en JS.
  }

  const verification = runVerificationTests();
  const benchmarkData = runFullBenchmark();
  return {
    verification,
    benchmarkData,
    usedPython: false,
  };
}

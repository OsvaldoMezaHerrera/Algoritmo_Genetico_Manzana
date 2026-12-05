/**
 * Generador pseudoaleatorio determinista Mulberry32 + transformada de Box-Muller.
 * Diseñado para reproducibilidad estricta por semilla entera sin dependencias externas.
 */

/**
 * Crea una instancia aislada del generador pseudoaleatorio a partir de una semilla entera.
 * @param {number} seed Semilla entera (ej. 1..30)
 */
export function createRNG(seed = 1) {
  let state = Number(seed) >>> 0;
  let spareGaussian = null;

  /**
   * Retorna un número flotante uniforme en [0, 1).
   * Algoritmo Mulberry32 de 32 bits.
   */
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Retorna un flotante uniforme en [min, max).
   * @param {number} min Límite inferior
   * @param {number} max Límite superior
   */
  function nextRange(min, max) {
    return min + next() * (max - min);
  }

  /**
   * Retorna un entero uniforme en [0, maxExclusive - 1].
   * @param {number} maxExclusive Cota superior exclusiva (> 0)
   */
  function nextInt(maxExclusive) {
    return Math.floor(next() * maxExclusive);
  }

  /**
   * Retorna una muestra con distribución normal N(mean, std^2)
   * empleando la transformada polar/trigonométrica de Box-Muller.
   * @param {number} mean Media μ
   * @param {number} std Desviación estándar σ
   */
  function nextGaussian(mean = 0, std = 1) {
    if (spareGaussian !== null) {
      const z1 = spareGaussian;
      spareGaussian = null;
      return mean + std * z1;
    }

    let u1 = 0;
    while (u1 <= 1e-12) {
      u1 = next();
    }
    const u2 = next();

    const radius = Math.sqrt(-2.0 * Math.log(u1));
    const theta = 2.0 * Math.PI * u2;
    const z0 = radius * Math.cos(theta);
    spareGaussian = radius * Math.sin(theta);

    return mean + std * z0;
  }

  return {
    next,
    nextRange,
    nextInt,
    nextGaussian,
  };
}

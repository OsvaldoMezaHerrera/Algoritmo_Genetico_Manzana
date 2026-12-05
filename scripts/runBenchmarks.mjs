#!/usr/bin/env node
/**
 * Script CLI reproducible para verificar el motor algorítmico y ejecutar las 270 corridas.
 * Uso: npm run benchmark
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  runVerificationTests,
  runFullBenchmark,
  formatMarkdownTables,
} from '../src/engine/benchmark.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const outputJsonPath = path.join(projectRoot, 'docs', 'resultados_benchmark.json');

console.log('================================================================================');
console.log('  OPTIMIZACIÓN CON RESTRICCIONES EN SELECCIÓN DE MANZANA — BENCHMARK (270 RUNS)');
console.log('================================================================================\n');

// 1. Pruebas obligatorias de verificación
console.log('1) Ejecutando pruebas unitarias de verificación del modelo matemático...\n');
const verification = runVerificationTests();

for (const check of verification.checks) {
  const badge = check.passed ? '[OK]' : '[FALLO]';
  console.log(`  ${badge} ${check.name}`);
  console.log(`       -> ${check.detail}`);
}
console.log('');

if (!verification.allPassed) {
  console.error('ERROR: Falló al menos una prueba de verificación obligatoria. Abortando.');
  process.exit(1);
}

// 2. Ejecución de las 270 corridas experimentales
console.log('2) Ejecutando protocolo experimental de 270 corridas (3 niveles × 3 algoritmos × 30 semillas)...\n');
const benchmarkData = runFullBenchmark();
const markdownTables = formatMarkdownTables(benchmarkData);

console.log(markdownTables.tableIII);
console.log('');
console.log(markdownTables.tableIV);
console.log('');

// 3. Exportación a docs/resultados_benchmark.json
fs.mkdirSync(path.dirname(outputJsonPath), { recursive: true });
const payload = {
  generatedAt: new Date().toISOString(),
  verification,
  ...benchmarkData,
};

fs.writeFileSync(outputJsonPath, JSON.stringify(payload, null, 2), 'utf-8');

console.log('--------------------------------------------------------------------------------');
console.log(
  `Protocolo completado en ${benchmarkData.protocol.totalBenchMs.toFixed(1)} ms (${benchmarkData.protocol.totalRuns} corridas).`
);
console.log(`Resultados guardados en: ${path.relative(projectRoot, outputJsonPath)}`);
console.log('================================================================================');

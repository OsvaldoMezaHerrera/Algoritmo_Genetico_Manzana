#!/usr/bin/env node
/**
 * Lanzador unificado de desarrollo (`npm run dev`).
 * Inicia simultáneamente el servidor HTTP del motor algorítmico en Python 3 (`backend/server.py`)
 * y el servidor de desarrollo Vite, garantizando cierre limpio y coordinado ante Ctrl+C (SIGINT/SIGTERM).
 */

import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const BACKEND_HOST = process.env.AG_BACKEND_HOST || '127.0.0.1';
const BACKEND_PORT = Number(process.env.AG_BACKEND_PORT || 8000);
const viteBin = path.join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const extraViteArgs = process.argv.slice(2);

let shuttingDown = false;
const children = new Set();

function waitForBackendReady(timeoutMs = 4000, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;

  return new Promise((resolve) => {
    const check = () => {
      if (shuttingDown) {
        resolve(false);
        return;
      }
      const req = http.get(
        {
          hostname: BACKEND_HOST,
          port: BACKEND_PORT,
          path: '/api/health',
          timeout: 300,
        },
        (res) => {
          res.resume();
          if (res.statusCode === 200) {
            resolve(true);
          } else if (Date.now() < deadline) {
            setTimeout(check, intervalMs);
          } else {
            resolve(false);
          }
        }
      );

      req.on('error', () => {
        if (Date.now() < deadline) {
          setTimeout(check, intervalMs);
        } else {
          resolve(false);
        }
      });

      req.on('timeout', () => {
        req.destroy();
      });
    };

    check();
  });
}

function shutdownAll(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  if (children.size === 0) {
    process.exit(exitCode);
  }

  for (const child of children) {
    if (!child.killed && child.exitCode === null) {
      try {
        child.kill('SIGTERM');
      } catch {
        // Proceso ya finalizado
      }
    }
  }

  const forceKillTimer = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null) {
        try {
          child.kill('SIGKILL');
        } catch {
          // Ignorar
        }
      }
    }
    process.exit(exitCode);
  }, 1500);
  forceKillTimer.unref();
}

function spawnManaged(command, args, label) {
  const child = spawn(command, args, {
    cwd: projectRoot,
    stdio: 'inherit',
    env: process.env,
  });

  children.add(child);

  child.on('error', (err) => {
    console.error(`[dev] Error al iniciar ${label}:`, err.message);
    shutdownAll(1);
  });

  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!shuttingDown) {
      const exitStatus = typeof code === 'number' ? code : signal ? 0 : 1;
      shutdownAll(exitStatus);
    } else if (children.size === 0) {
      process.exit(typeof code === 'number' ? code : 0);
    }
  });

  return child;
}

process.on('SIGINT', () => shutdownAll(0));
process.on('SIGTERM', () => shutdownAll(0));
process.on('SIGHUP', () => shutdownAll(0));

async function main() {
  // 1. Iniciar servidor HTTP del motor en Python 3 sin búfer de salida (-u)
  spawnManaged('python3', ['-u', path.join('backend', 'server.py')], 'Python 3 API');

  // Espera breve hasta que 127.0.0.1:8000 acepte conexiones para evitar errores de proxy iniciales
  await waitForBackendReady();

  if (shuttingDown) return;

  // 2. Iniciar servidor frontend Vite con proxy /api -> http://127.0.0.1:8000
  spawnManaged(process.execPath, [viteBin, ...extraViteArgs], 'Vite');
}

main();

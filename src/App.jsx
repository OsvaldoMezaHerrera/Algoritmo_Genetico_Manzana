import React from 'react';
import { Cpu, CheckCircle2, FlaskConical } from 'lucide-react';
import { LEVELS, GENE_BOUNDS } from './engine/problem.js';

export default function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="border-b border-slate-800 pb-6 flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-2">
              <Cpu className="w-4 h-4" />
              Ingeniería — 7.º Cuatrimestre · Inteligencia Artificial
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white">
              Optimización con Restricciones en Selección de Manzana (AG-R)
            </h1>
            <p className="text-slate-400 mt-2 text-sm md:text-base">
              Motor algorítmico desacoplado listo (`BA`, `AG-E`, `AG-R`) con PRNG determinista Mulberry32 y protocolo reproducible de 270 corridas.
            </p>
          </div>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Object.values(LEVELS).map((lvl) => (
            <div
              key={lvl.id}
              className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-emerald-400">
                  Nivel {lvl.id} — {lvl.name}
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xs text-slate-300 space-y-1 font-mono">
                <div>τ_tam ≥ {lvl.tauTam} mm</div>
                <div>τ_brix ≥ {lvl.tauBrix} °Brix</div>
                <div>τ_def ≤ {lvl.tauDef} %</div>
                <div className="pt-2 text-slate-400">
                  N = {lvl.N}, T = {lvl.T} ({lvl.N * (lvl.T + 1)} evals)
                </div>
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 flex items-center gap-4 text-sm text-slate-300">
          <FlaskConical className="w-5 h-5 text-amber-400 shrink-0" />
          <div>
            Espacio de búsqueda continuo:{' '}
            <span className="font-mono text-slate-200">
              x_tam ∈ [{GENE_BOUNDS.tam.min}, {GENE_BOUNDS.tam.max}] mm, x_brix ∈ [
              {GENE_BOUNDS.brix.min}, {GENE_BOUNDS.brix.max}] °Brix, x_def ∈ [
              {GENE_BOUNDS.def.min}, {GENE_BOUNDS.def.max}] %
            </span>
            . Ejecuta <code className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300">npm run benchmark</code> para correr el protocolo experimental completo.
          </div>
        </section>
      </div>
    </div>
  );
}

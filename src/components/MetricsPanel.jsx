import React from 'react';
import {
  Timer,
  MonitorPlay,
  Layers,
  Trophy,
  TrendingDown,
  ShieldAlert,
  ShieldCheck,
  Fingerprint,
  Percent,
} from 'lucide-react';
import TermTooltip from './TermTooltip.jsx';

/**
 * Panel de métricas experimentales con separación estricta entre
 * tiempo de búsqueda algorítmica (t_alg) y tiempo de animación visual (t_anim).
 */
export default function MetricsPanel({
  algorithmId,
  tAlgMs,
  tAnimMs,
  snapshot,
  maxGen,
  populationSize,
  cumulativeFeasibleCount,
}) {
  const hasSnapshot = Boolean(snapshot);
  const currentGen = hasSnapshot ? snapshot.gen : 0;
  const evalsSoFar = hasSnapshot ? (currentGen + 1) * populationSize : 0;
  const maxEvals = (maxGen + 1) * populationSize;
  const progressPct = hasSnapshot ? ((currentGen + 1) / (maxGen + 1)) * 100 : 0;

  const leader = snapshot?.best ?? null;
  const bestFeasible = snapshot?.bestFeasible ?? null;

  // Para BA reportamos el % acumulado sobre las muestras evaluadas (coincide con Tabla IV al finalizar);
  // para AG-E y AG-R reportamos el % de factibles en la población de la generación actual.
  const isBA = algorithmId === 'BA';
  const feasiblePct = hasSnapshot
    ? isBA
      ? evalsSoFar > 0
        ? (cumulativeFeasibleCount / evalsSoFar) * 100
        : 0
      : populationSize > 0
      ? (snapshot.feasibleCount / populationSize) * 100
      : 0
    : null;

  const feasibleSubtext = hasSnapshot
    ? isBA
      ? `${cumulativeFeasibleCount}/${evalsSoFar} acum. (lote: ${snapshot.feasibleCount}/${populationSize})`
      : `${snapshot.feasibleCount} de ${populationSize} individuos en gen. ${currentGen}`
    : 'Sin población activa';

  return (
    <section className="space-y-3">
      {/* Fila superior: Separación estricta t_alg vs. t_anim + Progreso generacional */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Tarjeta 1: Tiempo de búsqueda pura t_alg */}
        <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold uppercase tracking-wide">
            <span className="flex items-center gap-1.5">
              <Timer className="w-4 h-4" />
              <span>
                Tiempo de Búsqueda (
                <TermTooltip term="t_alg" className="font-mono lowercase">
                  t_alg
                </TermTooltip>
                )
              </span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30">
              Cómputo Aislado
            </span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {tAlgMs !== null ? `${tAlgMs.toFixed(3)} ms` : '— ms'}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Cronometrado de forma aislada antes de iniciar el renderizado.
          </p>
        </div>

        {/* Tarjeta 2: Tiempo de animación visual t_anim */}
        <div className="rounded-2xl border border-sky-500/30 bg-slate-900/90 p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs text-sky-400 font-semibold uppercase tracking-wide">
            <span className="flex items-center gap-1.5">
              <MonitorPlay className="w-4 h-4" />
              <span>
                Tiempo de Animación (
                <TermTooltip term="t_anim" className="font-mono lowercase">
                  t_anim
                </TermTooltip>
                )
              </span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30">
              Visualización
            </span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {hasSnapshot ? `${tAnimMs.toFixed(1)} ms` : '0.0 ms'}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Tiempo acumulado de reproducción visual en pantalla.
          </p>
        </div>

        {/* Tarjeta 3: Generación actual y presupuesto */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-300 font-semibold uppercase tracking-wide">
            <span className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-amber-400" />
              {isBA ? 'Bloque de Muestreo' : 'Generación Actual'}
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {evalsSoFar.toLocaleString('es-MX')} / {maxEvals.toLocaleString('es-MX')} evals
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-bold text-white">
              {hasSnapshot ? `${currentGen} / ${maxGen}` : `— / ${maxGen}`}
            </span>
            <span className="font-mono text-xs text-amber-300">
              {hasSnapshot ? `${progressPct.toFixed(0)}%` : '0%'}
            </span>
          </div>
          <div className="mt-2 w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Fila inferior: Calidad Q, Costo C, Violación V, Estados únicos y % Factibles */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Mejor Q */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <Trophy className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              Mejor Calidad <TermTooltip term="Q">Q(g)</TermTooltip>
            </span>
          </div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold ${
              !leader
                ? 'text-slate-500'
                : leader.feasible
                ? 'text-emerald-400'
                : 'text-amber-300'
            }`}
          >
            {leader ? leader.Q.toFixed(2) : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {!leader
              ? 'Escala [0, 100]'
              : leader.feasible
              ? 'Solución válida (V = 0)'
              : bestFeasible
              ? `Líder inviable · Q_fact = ${bestFeasible.Q.toFixed(2)}`
              : 'Sin factible hallado aún'}
          </div>
        </div>

        {/* Costo C = 100 - Q */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <TrendingDown className="w-3.5 h-3.5 text-sky-400" />
            <span>
              Costo <TermTooltip term="C">C = 100 − Q</TermTooltip>
            </span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-100">
            {leader ? leader.C.toFixed(2) : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {leader && !leader.feasible && bestFeasible
              ? `Factible: C = ${bestFeasible.C.toFixed(2)}`
              : 'Distancia al ideal (100)'}
          </div>
        </div>

        {/* Violación V */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {leader && leader.V === 0 ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
            )}
            <span>
              Violación <TermTooltip term="V">V(g)</TermTooltip>
            </span>
          </div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold ${
              !leader
                ? 'text-slate-500'
                : leader.V === 0
                ? 'text-emerald-400'
                : 'text-red-400'
            }`}
          >
            {leader ? leader.V.toFixed(2) : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {!leader
              ? 'Cumplimiento V = 0'
              : leader.V === 0
              ? '100% dentro de norma'
              : `Δtam:${leader.vTam.toFixed(1)} Δbx:${leader.vBrix.toFixed(1)} Δdef:${leader.vDef.toFixed(1)}`}
          </div>
        </div>

        {/* Estados únicos evaluados */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <Fingerprint className="w-3.5 h-3.5 text-violet-400" />
            Estados Únicos
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-slate-100">
            {hasSnapshot ? snapshot.uniqueStates.toLocaleString('es-MX') : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate">
            {hasSnapshot && evalsSoFar > 0
              ? `${((snapshot.uniqueStates / evalsSoFar) * 100).toFixed(1)}% de ${evalsSoFar} evals`
              : 'Celdas discretizadas'}
          </div>
        </div>

        {/* Porcentaje de individuos factibles */}
        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <Percent className="w-3.5 h-3.5 text-yellow-400" />
            Individuos Factibles
          </div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold ${
              feasiblePct === null
                ? 'text-slate-500'
                : feasiblePct > 0
                ? 'text-yellow-300'
                : 'text-red-400'
            }`}
          >
            {feasiblePct !== null ? `${feasiblePct.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 truncate" title={feasibleSubtext}>
            {feasibleSubtext}
          </div>
        </div>
      </div>
    </section>
  );
}

import React, { useState } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  Sliders,
  ChevronDown,
  ChevronUp,
  Gauge,
  Hash,
  Sparkles,
} from 'lucide-react';
import { ALGORITHMS } from '../engine/algorithms.js';
import { LEVELS, DEFAULT_GA_PARAMS } from '../engine/problem.js';

const ALGORITHM_FORMULAS = {
  BA: {
    badge: 'Base Aleatoria',
    formula: 'g ~ U([20,80] × [5,16] × [0,30])',
    detail: 'Muestreo uniforme independiente de N·(T+1) soluciones; conserva el mejor factible (V = 0).',
  },
  'AG-E': {
    badge: 'Penalización Lineal',
    formula: 'f_E(g) = Q(g) − V(g)',
    detail: 'Torneo k=3, cruce 1 punto y mutación gaussiana sin elitismo. Vulnerable a soluciones inviables con Q alto.',
  },
  'AG-R': {
    badge: 'Propuesta Restringida',
    formula: 'V=0 → Q  |  V>0 → Q − (100 + 1.8·V²)',
    detail: 'Toda solución inviable recibe f_R < 0 + elitismo factible estricto (hasta k_e = 2 individuos distintos).',
  },
};

/**
 * Panel lateral de configuración experimental y control de reproducción paso a paso.
 */
export default function ControlsPanel({
  algorithmId,
  onSelectAlgorithm,
  levelId,
  onSelectLevel,
  seed,
  onChangeSeed,
  customParams,
  onChangeCustomParam,
  onResetCustomParams,
  status, // 'idle' | 'running' | 'paused' | 'completed'
  currentGen,
  maxGen,
  speedGenPerSec,
  onChangeSpeed,
  onRun,
  onTogglePause,
  onNextStep,
  onReset,
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const activeLevel = LEVELS[levelId];
  const algMeta = ALGORITHM_FORMULAS[algorithmId];
  const isRunning = status === 'running';
  const isPaused = status === 'paused';
  const isCompleted = status === 'completed';
  const canPauseOrResume = isRunning || (isPaused && currentGen < maxGen);
  const canStepNext = !isCompleted;

  const totalEvaluations = customParams.N * (customParams.T + 1);
  const msPerGen = Math.round(1000 / speedGenPerSec);

  const isModifiedFromPreset =
    customParams.N !== activeLevel.N ||
    customParams.T !== activeLevel.T ||
    customParams.tauTam !== activeLevel.tauTam ||
    customParams.tauBrix !== activeLevel.tauBrix ||
    customParams.tauDef !== activeLevel.tauDef ||
    customParams.pc !== DEFAULT_GA_PARAMS.pc ||
    customParams.pm !== DEFAULT_GA_PARAMS.pm ||
    customParams.elitismCount !== DEFAULT_GA_PARAMS.elitismCount;

  const handleSeedInput = (e) => {
    const raw = e.target.value;
    if (raw === '') {
      onChangeSeed('');
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChangeSeed(Math.max(1, Math.min(999999, parsed)));
    }
  };

  const handleSeedBlur = () => {
    if (seed === '' || !Number.isFinite(Number(seed)) || Number(seed) < 1) {
      onChangeSeed(1);
    }
  };

  return (
    <aside className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-5 shadow-xl">
      {/* Encabezado del panel */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
            Panel de Configuración
          </h2>
        </div>
        <span
          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
            isRunning
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 animate-pulse'
              : isPaused
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              : isCompleted
              ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
              : 'bg-slate-800 text-slate-400 border-slate-700'
          }`}
        >
          {isRunning
            ? 'Animando'
            : isPaused
            ? 'En pausa'
            : isCompleted
            ? 'Finalizado'
            : 'Listo'}
        </span>
      </div>

      {/* 1. Selector de Algoritmo */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Algoritmo de Búsqueda
        </label>
        <div className="grid grid-cols-3 gap-2">
          {Object.values(ALGORITHMS).map((alg) => {
            const active = algorithmId === alg.id;
            return (
              <button
                key={alg.id}
                type="button"
                onClick={() => onSelectAlgorithm(alg.id)}
                className={`px-3 py-2.5 rounded-xl border text-center transition-all ${
                  active
                    ? alg.id === 'AG-R'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-sm shadow-emerald-500/20'
                      : 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm shadow-sky-500/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-sm font-bold">{alg.shortName}</div>
                <div className="text-[10px] opacity-80 truncate">
                  {alg.id === 'BA'
                    ? 'Aleatoria'
                    : alg.id === 'AG-E'
                    ? 'Estándar'
                    : 'Restringido'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Resumen matemático del algoritmo activo */}
        <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-300">
              {ALGORITHMS[algorithmId].name}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-medium">
              {algMeta.badge}
            </span>
          </div>
          <div className="font-mono text-xs text-emerald-400 bg-slate-900/90 px-2 py-1 rounded border border-slate-800/80">
            {algMeta.formula}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">{algMeta.detail}</p>
        </div>
      </div>

      {/* 2. Selector de Nivel de Dificultad */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Nivel de Dificultad Normativa
        </label>
        <div className="grid grid-cols-3 gap-2">
          {Object.values(LEVELS).map((lvl) => {
            const active = levelId === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onSelectLevel(lvl.id)}
                className={`px-2.5 py-2.5 rounded-xl border text-center transition-all ${
                  active
                    ? 'bg-amber-500/15 border-amber-400 text-amber-200 shadow-sm shadow-amber-500/10'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-bold">
                  {lvl.id} · {lvl.name}
                </div>
                <div className="text-[10px] font-mono opacity-80 mt-0.5">
                  {lvl.N}×{lvl.T + 1}
                </div>
              </button>
            );
          })}
        </div>

        {/* Resumen de umbrales activos */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 px-3 py-2.5 text-[11px] font-mono text-slate-300 space-y-1">
          <div className="flex items-center justify-between">
            <span>τ_tam ≥ {customParams.tauTam} mm</span>
            <span>τ_brix ≥ {customParams.tauBrix} °Brix</span>
            <span>τ_def ≤ {customParams.tauDef}%</span>
          </div>
          <div className="flex items-center justify-between text-slate-400 pt-1 border-t border-slate-800/70">
            <span>
              N = {customParams.N}, T = {customParams.T}
            </span>
            <span className="text-emerald-400 font-semibold">
              {totalEvaluations.toLocaleString('es-MX')} evals máx.
            </span>
          </div>
        </div>
      </div>

      {/* 3. Semilla PRNG (Mulberry32) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="seed-input"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400"
          >
            <Hash className="w-3.5 h-3.5 text-emerald-400" />
            Semilla PRNG (Mulberry32)
          </label>
          <span className="text-[10px] text-slate-500 font-mono">Protocolo: 1–30</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeSeed(Math.max(1, (Number(seed) || 1) - 1))}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-sm border border-slate-700 transition-colors"
            title="Decrementar semilla"
          >
            −
          </button>
          <input
            id="seed-input"
            type="number"
            min={1}
            max={999999}
            step={1}
            value={seed}
            onChange={handleSeedInput}
            onBlur={handleSeedBlur}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-center font-mono text-sm text-white focus:outline-none focus:border-emerald-400"
          />
          <button
            type="button"
            onClick={() => onChangeSeed(Math.min(999999, (Number(seed) || 1) + 1))}
            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-sm border border-slate-700 transition-colors"
            title="Incrementar semilla"
          >
            +
          </button>
        </div>
      </div>

      {/* 4. Controles de Ejecución y Animación */}
      <div className="space-y-3 pt-2 border-t border-slate-800">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
          Controles de Ejecución
        </label>

        <div className="grid grid-cols-2 gap-2">
          {/* Botón Ejecutar */}
          <button
            type="button"
            onClick={onRun}
            className="col-span-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.99]"
          >
            <Play className="w-4 h-4 fill-current" />
            {status === 'idle' ? 'Ejecutar Búsqueda y Animación' : 'Volver a Ejecutar'}
          </button>

          {/* Pausar / Reanudar */}
          <button
            type="button"
            onClick={onTogglePause}
            disabled={!canPauseOrResume}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
              canPauseOrResume
                ? isPaused
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-900/40 border-slate-800/60 text-slate-600 cursor-not-allowed'
            }`}
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5" />
                Reanudar
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pausar
              </>
            )}
          </button>

          {/* Paso siguiente */}
          <button
            type="button"
            onClick={onNextStep}
            disabled={!canStepNext}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
              canStepNext
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:border-slate-600'
                : 'bg-slate-900/40 border-slate-800/60 text-slate-600 cursor-not-allowed'
            }`}
          >
            <SkipForward className="w-3.5 h-3.5" />
            Paso siguiente
          </button>

          {/* Reiniciar */}
          <button
            type="button"
            onClick={onReset}
            disabled={status === 'idle'}
            className={`col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all ${
              status !== 'idle'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                : 'bg-slate-900/40 border-slate-800/60 text-slate-600 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reiniciar Estado
          </button>
        </div>

        {/* Slider de Velocidad de Animación */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-300">
              <Gauge className="w-3.5 h-3.5 text-sky-400" />
              Velocidad de animación
            </span>
            <span className="font-mono text-sky-300">
              {speedGenPerSec} gen/s ({msPerGen} ms/paso)
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={60}
            step={1}
            value={speedGenPerSec}
            onChange={(e) => onChangeSpeed(Number(e.target.value))}
            className="w-full accent-emerald-400 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>Lenta (1 gen/s)</span>
            <span>Media (15 gen/s)</span>
            <span>Rápida (60 gen/s)</span>
          </div>
        </div>
      </div>

      {/* 5. Parámetros Ajustables sin editar código */}
      <div className="pt-2 border-t border-slate-800">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="w-full flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors py-1"
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Ajuste Fino de Parámetros
            {isModifiedFromPreset && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300">
                Personalizado
              </span>
            )}
          </span>
          {showAdvanced ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showAdvanced && (
          <div className="mt-3 space-y-3 rounded-xl bg-slate-950/80 border border-slate-800 p-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Población N
                </label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  step={2}
                  value={customParams.N}
                  onChange={(e) =>
                    onChangeCustomParam('N', Math.max(4, Math.min(500, Number(e.target.value) || 10)))
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Generaciones T
                </label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  step={1}
                  value={customParams.T}
                  onChange={(e) =>
                    onChangeCustomParam('T', Math.max(1, Math.min(300, Number(e.target.value) || 5)))
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Umbral τ_tam (mm)
                </label>
                <input
                  type="number"
                  min={20}
                  max={80}
                  step={1}
                  value={customParams.tauTam}
                  onChange={(e) =>
                    onChangeCustomParam(
                      'tauTam',
                      Math.max(20, Math.min(80, Number(e.target.value) || 20))
                    )
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Umbral τ_brix (°Brix)
                </label>
                <input
                  type="number"
                  min={5}
                  max={16}
                  step={0.5}
                  value={customParams.tauBrix}
                  onChange={(e) =>
                    onChangeCustomParam(
                      'tauBrix',
                      Math.max(5, Math.min(16, Number(e.target.value) || 5))
                    )
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Umbral τ_def (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={1}
                  value={customParams.tauDef}
                  onChange={(e) =>
                    onChangeCustomParam(
                      'tauDef',
                      Math.max(0, Math.min(30, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Prob. Cruce p_c
                </label>
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  value={customParams.pc}
                  onChange={(e) =>
                    onChangeCustomParam(
                      'pc',
                      Math.max(0, Math.min(1, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Prob. Mutación p_m
                </label>
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  value={customParams.pm}
                  onChange={(e) =>
                    onChangeCustomParam(
                      'pm',
                      Math.max(0, Math.min(1, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Elitismo AG-R (k_e)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  value={customParams.elitismCount}
                  onChange={(e) =>
                    onChangeCustomParam(
                      'elitismCount',
                      Math.max(0, Math.min(10, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100"
                />
              </div>
            </div>

            {isModifiedFromPreset && (
              <button
                type="button"
                onClick={onResetCustomParams}
                className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-semibold border border-slate-700 transition-colors"
              >
                Restaurar Valores Oficiales del Nivel {levelId}
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

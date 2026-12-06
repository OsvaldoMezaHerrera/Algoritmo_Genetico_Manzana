import React, { useState, useEffect, useRef } from 'react';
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
  AlertCircle,
} from 'lucide-react';
import { ALGORITHMS } from '../engine/algorithms.js';
import { LEVELS, DEFAULT_GA_PARAMS, GENE_BOUNDS } from '../engine/problem.js';
import TermTooltip from './TermTooltip.jsx';

const SEED_MIN = 1;
const SEED_MAX = 30;

const PARAM_SPECS = Object.freeze({
  N: {
    key: 'N',
    label: 'Población N',
    min: 10,
    max: 300,
    step: 1,
    integer: true,
    unit: '',
    hint: '10–300',
  },
  T: {
    key: 'T',
    label: 'Generaciones T',
    min: 5,
    max: 200,
    step: 1,
    integer: true,
    unit: '',
    hint: '5–200',
  },
  tauTam: {
    key: 'tauTam',
    label: 'Umbral τ_tam (mm)',
    tooltipTerm: 'tau_tam',
    min: GENE_BOUNDS.tam.min,
    max: GENE_BOUNDS.tam.max,
    step: 1,
    integer: false,
    unit: ' mm',
    hint: '20–80 mm',
  },
  tauBrix: {
    key: 'tauBrix',
    label: 'Umbral τ_brix (°Brix)',
    tooltipTerm: 'tau_brix',
    min: GENE_BOUNDS.brix.min,
    max: GENE_BOUNDS.brix.max,
    step: 0.5,
    integer: false,
    unit: ' °Brix',
    hint: '5–16 °Brix',
  },
  tauDef: {
    key: 'tauDef',
    label: 'Umbral τ_def (%)',
    tooltipTerm: 'tau_def',
    min: GENE_BOUNDS.def.min,
    max: GENE_BOUNDS.def.max,
    step: 1,
    integer: false,
    unit: '%',
    hint: '0–30%',
  },
  pc: {
    key: 'pc',
    label: 'Prob. Cruce p_c',
    min: 0,
    max: 1,
    step: 0.05,
    integer: false,
    unit: '',
    hint: '0.00–1.00',
  },
  pm: {
    key: 'pm',
    label: 'Prob. Mutación p_m',
    min: 0,
    max: 1,
    step: 0.05,
    integer: false,
    unit: '',
    hint: '0.00–1.00',
  },
  elitismCount: {
    key: 'elitismCount',
    label: 'Elitismo AG-R (k_e)',
    min: 0,
    max: 10,
    step: 1,
    integer: true,
    unit: '',
    hint: '0–10',
  },
});

const PARAM_ORDER = [
  'N',
  'T',
  'tauTam',
  'tauBrix',
  'tauDef',
  'pc',
  'pm',
  'elitismCount',
];

function buildDraftsFromParams(params) {
  return {
    N: String(params.N),
    T: String(params.T),
    tauTam: String(params.tauTam),
    tauBrix: String(params.tauBrix),
    tauDef: String(params.tauDef),
    pc: String(params.pc),
    pm: String(params.pm),
    elitismCount: String(params.elitismCount),
  };
}

function isNavigationKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return true;
  return [
    'Backspace',
    'Delete',
    'Tab',
    'Enter',
    'Escape',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
  ].includes(e.key);
}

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
  const [seedDraft, setSeedDraft] = useState(() => String(seed));
  const [seedWarning, setSeedWarning] = useState(null);
  const [paramDrafts, setParamDrafts] = useState(() => buildDraftsFromParams(customParams));
  const [paramWarning, setParamWarning] = useState(null);

  const seedFocusedRef = useRef(false);
  const focusedParamRef = useRef(null);

  const activeLevel = LEVELS[levelId];
  const algMeta = ALGORITHM_FORMULAS[algorithmId];
  const isRunning = status === 'running';
  const isPaused = status === 'paused';
  const isCompleted = status === 'completed';
  const canPauseOrResume = isRunning || (isPaused && currentGen < maxGen);
  const canStepNext = !isCompleted;

  const numericSeed = Math.max(
    SEED_MIN,
    Math.min(SEED_MAX, Math.trunc(Number(seed) || SEED_MIN))
  );
  const isMinSeed = numericSeed <= SEED_MIN;
  const isMaxSeed = numericSeed >= SEED_MAX;

  // Sincroniza borradores locales cuando cambian las propiedades desde fuera del campo activo
  useEffect(() => {
    if (!seedFocusedRef.current) {
      setSeedDraft(String(numericSeed));
    }
  }, [numericSeed]);

  useEffect(() => {
    setParamWarning(null);
  }, [levelId]);

  useEffect(() => {
    setParamDrafts((prev) => {
      const next = buildDraftsFromParams(customParams);
      const activeKey = focusedParamRef.current;
      if (activeKey && Object.prototype.hasOwnProperty.call(prev, activeKey)) {
        next[activeKey] = prev[activeKey];
      }
      return next;
    });
  }, [customParams]);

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

  const handleDecrementSeed = () => {
    if (isMinSeed) return;
    const next = Math.max(SEED_MIN, numericSeed - 1);
    setSeedDraft(String(next));
    setSeedWarning(null);
    onChangeSeed(next);
  };

  const handleIncrementSeed = () => {
    if (isMaxSeed) return;
    const next = Math.min(SEED_MAX, numericSeed + 1);
    setSeedDraft(String(next));
    setSeedWarning(null);
    onChangeSeed(next);
  };

  const handleSeedKeyDown = (e) => {
    if (isNavigationKey(e)) return;
    if (e.key.length === 1 && !/^\d$/.test(e.key)) {
      e.preventDefault();
      setSeedDraft(String(SEED_MIN));
      onChangeSeed(SEED_MIN);
      setSeedWarning(
        e.key === '-'
          ? 'No se admiten valores negativos: la semilla volvió a 1 (rango [1, 30]).'
          : 'Solo se permiten enteros entre 1 y 30: la semilla volvió a 1.'
      );
    }
  };

  const handleSeedInput = (e) => {
    const raw = e.target.value;

    if (e.target.validity?.badInput) {
      setSeedDraft(String(SEED_MIN));
      onChangeSeed(SEED_MIN);
      setSeedWarning('Entrada inválida: la semilla volvió a 1 (rango permitido: 1 a 30).');
      return;
    }

    if (raw === '') {
      setSeedDraft('');
      return;
    }

    const trimmed = raw.trim();
    const num = Number(trimmed);

    if (!Number.isFinite(num) || !/^-?\d+(\.\d+)?$/.test(trimmed)) {
      setSeedDraft(String(SEED_MIN));
      onChangeSeed(SEED_MIN);
      setSeedWarning('Entrada inválida: la semilla volvió a 1 (rango permitido: 1 a 30).');
      return;
    }

    if (num < SEED_MIN) {
      setSeedDraft(String(SEED_MIN));
      onChangeSeed(SEED_MIN);
      setSeedWarning('Valor fuera de rango (< 1): la semilla volvió a 1.');
      return;
    }

    if (num > SEED_MAX) {
      setSeedDraft(String(SEED_MAX));
      onChangeSeed(SEED_MAX);
      setSeedWarning('Valor fuera de rango (> 30): la semilla se acotó a 30.');
      return;
    }

    const intVal = Math.trunc(num);
    if (!Number.isInteger(num)) {
      setSeedDraft(String(intVal));
      onChangeSeed(intVal);
      setSeedWarning(`Solo enteros: la semilla se ajustó a ${intVal} (rango [1, 30]).`);
      return;
    }

    setSeedDraft(String(intVal));
    setSeedWarning(null);
    onChangeSeed(intVal);
  };

  const handleSeedBlur = () => {
    seedFocusedRef.current = false;
    const trimmed = seedDraft.trim();
    const num = Number(trimmed);

    if (trimmed === '' || !Number.isFinite(num) || num < SEED_MIN) {
      setSeedDraft(String(SEED_MIN));
      onChangeSeed(SEED_MIN);
      setSeedWarning('Valor vacío o menor a 1: la semilla volvió a 1 (rango [1, 30]).');
      return;
    }

    if (num > SEED_MAX) {
      setSeedDraft(String(SEED_MAX));
      onChangeSeed(SEED_MAX);
      setSeedWarning('Valor mayor a 30: la semilla se acotó a 30 (rango [1, 30]).');
      return;
    }

    const intVal = Math.trunc(num);
    setSeedDraft(String(intVal));
    onChangeSeed(intVal);
  };

  const getParamMax = (key) => {
    const spec = PARAM_SPECS[key];
    if (key === 'elitismCount') {
      return Math.min(spec.max, customParams.N);
    }
    return spec.max;
  };

  const handleParamKeyDown = (key, e) => {
    if (isNavigationKey(e)) return;
    const spec = PARAM_SPECS[key];
    const allowedPattern = spec.integer ? /^\d$/ : /^[\d.]$/;
    if (e.key.length === 1 && !allowedPattern.test(e.key)) {
      e.preventDefault();
      if (e.key === '-' || /[a-zA-Z]/.test(e.key)) {
        setParamDrafts((prev) => ({ ...prev, [key]: String(spec.min) }));
        onChangeCustomParam(key, spec.min);
        setParamWarning(
          `${spec.label}: entrada inválida, acotada a ${spec.min}${spec.unit} (rango [${spec.min}, ${getParamMax(key)}]${spec.unit}).`
        );
      }
    }
  };

  const handleParamChange = (key, e) => {
    const spec = PARAM_SPECS[key];
    const maxVal = getParamMax(key);
    const raw = e.target.value;

    if (e.target.validity?.badInput) {
      setParamDrafts((prev) => ({ ...prev, [key]: String(spec.min) }));
      onChangeCustomParam(key, spec.min);
      setParamWarning(
        `${spec.label}: entrada no numérica, restablecida a ${spec.min}${spec.unit}.`
      );
      return;
    }

    if (raw === '') {
      setParamDrafts((prev) => ({ ...prev, [key]: '' }));
      return;
    }

    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0 || (num === 0 && spec.min > 0)) {
      setParamDrafts((prev) => ({ ...prev, [key]: String(spec.min) }));
      onChangeCustomParam(key, spec.min);
      setParamWarning(
        `${spec.label}: valor fuera de rango, acotado al mínimo (${spec.min}${spec.unit}).`
      );
      return;
    }

    if (num > maxVal) {
      const clampedMax = spec.integer ? Math.trunc(maxVal) : maxVal;
      setParamDrafts((prev) => ({ ...prev, [key]: String(clampedMax) }));
      onChangeCustomParam(key, clampedMax);
      setParamWarning(
        `${spec.label}: valor fuera de rango, acotado al máximo (${clampedMax}${spec.unit}).`
      );
      return;
    }

    if (num < spec.min) {
      // Permite teclear dígitos intermedios (p. ej. '4' camino a '45' en τ_tam ∈ [20, 80]),
      // manteniendo en el estado real el valor acotado al mínimo seguro.
      setParamDrafts((prev) => ({ ...prev, [key]: raw }));
      onChangeCustomParam(key, spec.min);
      return;
    }

    const validVal = spec.integer ? Math.trunc(num) : num;
    setParamDrafts((prev) => ({
      ...prev,
      [key]: spec.integer && !Number.isInteger(num) ? String(validVal) : raw,
    }));
    setParamWarning(null);
    onChangeCustomParam(key, validVal);
  };

  const handleParamBlur = (key) => {
    focusedParamRef.current = null;
    const spec = PARAM_SPECS[key];
    const maxVal = getParamMax(key);
    const raw = String(paramDrafts[key] ?? '').trim();
    const num = Number(raw);

    if (raw === '' || !Number.isFinite(num) || num < spec.min) {
      setParamDrafts((prev) => ({ ...prev, [key]: String(spec.min) }));
      onChangeCustomParam(key, spec.min);
      setParamWarning(
        `${spec.label}: ajustado al rango válido [${spec.min}, ${maxVal}]${spec.unit}.`
      );
      return;
    }

    if (num > maxVal) {
      const clampedMax = spec.integer ? Math.trunc(maxVal) : maxVal;
      setParamDrafts((prev) => ({ ...prev, [key]: String(clampedMax) }));
      onChangeCustomParam(key, clampedMax);
      setParamWarning(
        `${spec.label}: ajustado al rango válido [${spec.min}, ${clampedMax}]${spec.unit}.`
      );
      return;
    }

    const cleanVal = spec.integer ? Math.trunc(num) : Number(num.toFixed(4));
    setParamDrafts((prev) => ({ ...prev, [key]: String(cleanVal) }));
    onChangeCustomParam(key, cleanVal);
  };

  const handleRestorePresets = () => {
    focusedParamRef.current = null;
    setParamWarning(null);
    onResetCustomParams();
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
                <div className="text-sm font-bold">
                  <TermTooltip term={alg.id} focusable={false}>
                    {alg.shortName}
                  </TermTooltip>
                </div>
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
            <span>
              <TermTooltip term="tau_tam">τ_tam</TermTooltip> ≥ {customParams.tauTam} mm
            </span>
            <span>
              <TermTooltip term="tau_brix">τ_brix</TermTooltip> ≥ {customParams.tauBrix} °Brix
            </span>
            <span>
              <TermTooltip term="tau_def">τ_def</TermTooltip> ≤ {customParams.tauDef}%
            </span>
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

      {/* 3. Semilla PRNG (Mulberry32) restringida estrictamente a enteros [1, 30] */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="seed-input"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400"
          >
            <Hash className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              Semilla PRNG (<TermTooltip term="Mulberry32">Mulberry32</TermTooltip>)
            </span>
          </label>
          <span className="text-[10px] text-slate-400 font-mono">Rango estricto: 1–30</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isMinSeed}
            onClick={handleDecrementSeed}
            className={`px-3 py-2 rounded-lg font-mono text-sm border transition-colors ${
              isMinSeed
                ? 'bg-slate-900/50 text-slate-600 border-slate-800 cursor-not-allowed'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 cursor-pointer'
            }`}
            title={isMinSeed ? 'Límite mínimo alcanzado (1)' : 'Decrementar semilla'}
            aria-label="Decrementar semilla"
          >
            −
          </button>
          <input
            id="seed-input"
            type="number"
            inputMode="numeric"
            min={SEED_MIN}
            max={SEED_MAX}
            step={1}
            value={seedDraft}
            onFocus={() => {
              seedFocusedRef.current = true;
            }}
            onKeyDown={handleSeedKeyDown}
            onChange={handleSeedInput}
            onBlur={handleSeedBlur}
            className={`w-full rounded-lg bg-slate-950 border px-3 py-2 text-center font-mono text-sm text-white focus:outline-none transition-colors ${
              seedWarning
                ? 'border-amber-500/70 focus:border-amber-400'
                : 'border-slate-700 focus:border-emerald-400'
            }`}
          />
          <button
            type="button"
            disabled={isMaxSeed}
            onClick={handleIncrementSeed}
            className={`px-3 py-2 rounded-lg font-mono text-sm border transition-colors ${
              isMaxSeed
                ? 'bg-slate-900/50 text-slate-600 border-slate-800 cursor-not-allowed'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 cursor-pointer'
            }`}
            title={isMaxSeed ? 'Límite máximo alcanzado (30)' : 'Incrementar semilla'}
            aria-label="Incrementar semilla"
          >
            +
          </button>
        </div>
        {seedWarning && (
          <p
            role="status"
            aria-live="polite"
            className="flex items-start gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5 leading-snug"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
            <span>{seedWarning}</span>
          </p>
        )}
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
              {PARAM_ORDER.map((key) => {
                const spec = PARAM_SPECS[key];
                const effectiveMax = getParamMax(key);
                return (
                  <div key={key}>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <label
                        htmlFor={`param-${key}`}
                        className="block text-[11px] text-slate-300 truncate"
                      >
                        {spec.tooltipTerm ? (
                          <TermTooltip term={spec.tooltipTerm}>{spec.label}</TermTooltip>
                        ) : (
                          spec.label
                        )}
                      </label>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        [{spec.min}–{effectiveMax}]
                      </span>
                    </div>
                    <input
                      id={`param-${key}`}
                      type="number"
                      min={spec.min}
                      max={effectiveMax}
                      step={spec.step}
                      value={paramDrafts[key]}
                      onFocus={() => {
                        focusedParamRef.current = key;
                      }}
                      onKeyDown={(e) => handleParamKeyDown(key, e)}
                      onChange={(e) => handleParamChange(key, e)}
                      onBlur={() => handleParamBlur(key)}
                      className="w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-slate-100 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                );
              })}
            </div>

            {paramWarning && (
              <p
                role="status"
                aria-live="polite"
                className="flex items-start gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5 leading-snug"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
                <span>{paramWarning}</span>
              </p>
            )}

            {isModifiedFromPreset && (
              <button
                type="button"
                onClick={handleRestorePresets}
                className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-semibold border border-slate-700 transition-colors cursor-pointer"
              >
                Restaurar Valores Predeterminados del Nivel {levelId}
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

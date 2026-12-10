import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Cpu,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Activity,
  FlaskConical,
} from 'lucide-react';
import { LEVELS, DEFAULT_GA_PARAMS, GENE_BOUNDS, clamp } from './engine/problem.js';
import { ALGORITHMS } from './engine/algorithms.js';
import { checkPythonEngineHealth, executeAlgorithmRun } from './engine/apiClient.js';
import ControlsPanel from './components/ControlsPanel.jsx';
import ScatterCanvas from './components/ScatterCanvas.jsx';
import MetricsPanel from './components/MetricsPanel.jsx';
import BenchmarkView from './components/BenchmarkView.jsx';
import TermTooltip from './components/TermTooltip.jsx';

function buildPresetParams(levelId) {
  const lvl = LEVELS[levelId] ?? LEVELS[1];
  return {
    N: lvl.N,
    T: lvl.T,
    tauTam: lvl.tauTam,
    tauBrix: lvl.tauBrix,
    tauDef: lvl.tauDef,
    pc: DEFAULT_GA_PARAMS.pc,
    pm: DEFAULT_GA_PARAMS.pm,
    elitismCount: DEFAULT_GA_PARAMS.elitismCount,
  };
}

function sanitizeCustomParams(params, levelId) {
  const preset = buildPresetParams(levelId);
  const clampParam = (val, fallback, min, max, integer = false) => {
    const num = Number(val);
    if (val === '' || val === null || val === undefined || !Number.isFinite(num)) {
      return fallback;
    }
    const bounded = clamp(num, min, max);
    return integer ? Math.trunc(bounded) : bounded;
  };

  const N = clampParam(params.N, preset.N, 10, 300, true);
  return {
    N,
    T: clampParam(params.T, preset.T, 5, 200, true),
    tauTam: clampParam(params.tauTam, preset.tauTam, GENE_BOUNDS.tam.min, GENE_BOUNDS.tam.max),
    tauBrix: clampParam(
      params.tauBrix,
      preset.tauBrix,
      GENE_BOUNDS.brix.min,
      GENE_BOUNDS.brix.max
    ),
    tauDef: clampParam(params.tauDef, preset.tauDef, GENE_BOUNDS.def.min, GENE_BOUNDS.def.max),
    pc: clampParam(params.pc, preset.pc, 0, 1),
    pm: clampParam(params.pm, preset.pm, 0, 1),
    elitismCount: clampParam(params.elitismCount, preset.elitismCount, 0, Math.min(10, N), true),
  };
}

function clampSeed(rawSeed) {
  const num = Number(rawSeed);
  if (rawSeed === '' || rawSeed === null || rawSeed === undefined || !Number.isFinite(num)) {
    return 1;
  }
  return Math.max(1, Math.min(30, Math.trunc(num)));
}
export default function App() {
  // Pestaña activa de navegación principal y estado de conexión al motor Python 3
  const [activeTab, setActiveTab] = useState('simulator'); // 'simulator' | 'benchmark'
  const [benchmarkBundle, setBenchmarkBundle] = useState(null);
  const [pythonConnected, setPythonConnected] = useState(false);

  // Configuración experimental del simulador en vivo
  const [algorithmId, setAlgorithmId] = useState('AG-R');
  const [levelId, setLevelId] = useState(1);
  const [seed, setSeed] = useState(1);
  const [customParams, setCustomParams] = useState(() => buildPresetParams(1));

  // Estado del controlador de reproducción desacoplado
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'paused' | 'completed'
  const [runData, setRunData] = useState(null);
  const [genIndex, setGenIndex] = useState(0);
  const [tAnimMs, setTAnimMs] = useState(0);
  const [speedGenPerSec, setSpeedGenPerSec] = useState(12);

  // Referencias mutables para el bucle requestAnimationFrame sin cierres obsoletos
  const rafIdRef = useRef(null);
  const lastFrameTimeRef = useRef(0);
  const stepAccumMsRef = useRef(0);
  const animTotalMsRef = useRef(0);
  const genIndexRef = useRef(0);
  const maxGenRef = useRef(customParams.T);
  const speedRef = useRef(speedGenPerSec);
  const runReqIdRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let retryTimer = null;

    const verifyHealth = async (attempt = 0) => {
      const health = await checkPythonEngineHealth();
      if (cancelled) return;
      if (health.connected) {
        setPythonConnected(true);
        return;
      }
      if (attempt < 4) {
        retryTimer = setTimeout(() => verifyHealth(attempt + 1), 400);
      } else {
        setPythonConnected(false);
      }
    };

    verifyHealth();
    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
      }
    };
  }, []);

  useEffect(() => {
    speedRef.current = speedGenPerSec;
  }, [speedGenPerSec]);

  const stopRaf = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  useEffect(() => () => stopRaf(), [stopRaf]);

  // Reinicio limpio al estado inicial ('idle')
  const resetPlayback = useCallback(() => {
    runReqIdRef.current += 1;
    stopRaf();
    setStatus('idle');
    setRunData(null);
    setGenIndex(0);
    setTAnimMs(0);
    genIndexRef.current = 0;
    stepAccumMsRef.current = 0;
    animTotalMsRef.current = 0;
  }, [stopRaf]);

  // Cambios de configuración detienen cualquier reproducción previa
  const handleSelectAlgorithm = (nextAlg) => {
    resetPlayback();
    setAlgorithmId(nextAlg);
  };

  const handleSelectLevel = (nextLvl) => {
    resetPlayback();
    setLevelId(nextLvl);
    setCustomParams(buildPresetParams(nextLvl));
  };

  const handleChangeSeed = (nextSeed) => {
    resetPlayback();
    setSeed(clampSeed(nextSeed));
  };

  const handleChangeCustomParam = (key, value) => {
    resetPlayback();
    setCustomParams((prev) => sanitizeCustomParams({ ...prev, [key]: value }, levelId));
  };

  const handleResetCustomParams = () => {
    resetPlayback();
    setCustomParams(buildPresetParams(levelId));
  };

  /**
   * Ejecuta el motor algorítmico en Python 3 (con respaldo local en JS si no responde)
   * de forma estrictamente aislada ANTES de iniciar cualquier fotograma de animación
   * (garantizando separación estricta t_alg vs. t_anim).
   */
  const computeIsolatedRun = useCallback(async () => {
    const validSeed = clampSeed(seed);
    if (seed !== validSeed) {
      setSeed(validSeed);
    }

    const safeParams = sanitizeCustomParams(customParams, levelId);

    const config = {
      level: levelId,
      ...safeParams,
      recordHistory: true,
    };

    const { result, usedPython } = await executeAlgorithmRun(algorithmId, config, validSeed);
    setPythonConnected(usedPython);

    // Precalcular conteo acumulado de factibles por paso para O(1) en BA
    const cumulativeFeasible = [];
    let runningSum = 0;
    for (let i = 0; i < result.history.length; i += 1) {
      runningSum += result.history[i].feasibleCount;
      cumulativeFeasible.push(runningSum);
    }

    return {
      ...result,
      cumulativeFeasible,
    };
  }, [algorithmId, levelId, seed, customParams]);

  // Bucle reactivo de animación mediante requestAnimationFrame
  useEffect(() => {
    if (status !== 'running' || !runData) {
      return undefined;
    }

    lastFrameTimeRef.current = performance.now();

    const tick = (now) => {
      const dt = Math.max(0, now - lastFrameTimeRef.current);
      lastFrameTimeRef.current = now;

      animTotalMsRef.current += dt;
      stepAccumMsRef.current += dt;

      const intervalMs = 1000 / Math.max(1, speedRef.current);
      const maxG = maxGenRef.current;
      let nextGen = genIndexRef.current;

      if (stepAccumMsRef.current >= intervalMs) {
        const steps = Math.floor(stepAccumMsRef.current / intervalMs);
        stepAccumMsRef.current -= steps * intervalMs;
        nextGen = Math.min(maxG, nextGen + steps);
      }

      setTAnimMs(animTotalMsRef.current);

      if (nextGen !== genIndexRef.current) {
        genIndexRef.current = nextGen;
        setGenIndex(nextGen);
      }

      if (nextGen >= maxG) {
        rafIdRef.current = null;
        setStatus('completed');
        return;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
    return () => stopRaf();
  }, [status, runData, stopRaf]);

  // Acción: Ejecutar desde t = 0
  const handleRun = async () => {
    stopRaf();
    const reqId = ++runReqIdRef.current;
    const computed = await computeIsolatedRun();
    if (reqId !== runReqIdRef.current) return;

    const lastGen = computed.history.length - 1;

    maxGenRef.current = lastGen;
    genIndexRef.current = 0;
    stepAccumMsRef.current = 0;
    animTotalMsRef.current = 0;

    setRunData(computed);
    setGenIndex(0);
    setTAnimMs(0);
    setStatus(lastGen <= 0 ? 'completed' : 'running');
  };

  // Acción: Pausar / Reanudar
  const handleTogglePause = () => {
    if (status === 'running') {
      stopRaf();
      setStatus('paused');
    } else if (status === 'paused' && runData && genIndex < runData.history.length - 1) {
      stepAccumMsRef.current = 0;
      setStatus('running');
    }
  };

  // Acción: Paso siguiente (t -> t + 1)
  const handleNextStep = async () => {
    stopRaf();

    if (!runData || status === 'idle') {
      const reqId = ++runReqIdRef.current;
      const computed = await computeIsolatedRun();
      if (reqId !== runReqIdRef.current) return;

      const tStepStart = performance.now();
      const lastGen = computed.history.length - 1;
      maxGenRef.current = lastGen;
      genIndexRef.current = 0;
      stepAccumMsRef.current = 0;
      animTotalMsRef.current = 0;

      setRunData(computed);
      setGenIndex(0);
      setStatus(lastGen <= 0 ? 'completed' : 'paused');

      requestAnimationFrame(() => {
        const stepPaintMs = performance.now() - tStepStart;
        animTotalMsRef.current += stepPaintMs;
        setTAnimMs(animTotalMsRef.current);
      });
      return;
    }

    const tStepStart = performance.now();
    const lastGen = runData.history.length - 1;
    if (genIndexRef.current < lastGen) {
      const nextGen = genIndexRef.current + 1;
      genIndexRef.current = nextGen;
      setGenIndex(nextGen);
      setStatus(nextGen >= lastGen ? 'completed' : 'paused');

      requestAnimationFrame(() => {
        const stepPaintMs = performance.now() - tStepStart;
        animTotalMsRef.current += stepPaintMs;
        setTAnimMs(animTotalMsRef.current);
      });
    }
  };

  const handleSwitchTab = (nextTab) => {
    if (nextTab === activeTab) return;
    if (nextTab === 'benchmark' && status === 'running') {
      stopRaf();
      setStatus('paused');
    }
    setActiveTab(nextTab);
  };

  const activeSnapshot = runData ? runData.history[genIndex] : null;
  const activeCumulativeFeasible = runData ? runData.cumulativeFeasible[genIndex] : 0;
  const maxGen = runData ? runData.history.length - 1 : customParams.T;

  const thresholds = useMemo(
    () => ({
      tauTam: customParams.tauTam,
      tauBrix: customParams.tauBrix,
      tauDef: customParams.tauDef,
    }),
    [customParams.tauTam, customParams.tauBrix, customParams.tauDef]
  );

  const currentLeader = activeSnapshot?.best ?? null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 md:px-8 md:py-8">
      <div className="max-w-[1440px] mx-auto space-y-6">
        {/* Encabezado Principal */}
        <header className="border-b border-slate-800/90 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
              <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
                <Cpu className="w-4 h-4" />
                Optimización Evolutiva con Restricciones · Control de Calidad Agroindustrial
              </div>
              {pythonConnected && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-mono font-medium text-emerald-300"
                  title="Motor algorítmico activo ejecutándose en Python 3"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Motor: Python 3
                </span>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              Selección Óptima de Manzana mediante Algoritmo Genético Restringido (
              <TermTooltip term="AG-R">AG-R</TermTooltip>)
            </h1>
            <p className="text-slate-400 mt-1 text-sm">
              Simulador interactivo con separación estricta entre tiempo de cómputo algorítmico (
              <TermTooltip term="t_alg" className="text-emerald-300 font-mono">
                t_alg
              </TermTooltip>
              ) y reproducción gráfica (
              <TermTooltip term="t_anim" className="text-sky-300 font-mono">
                t_anim
              </TermTooltip>
              ).
            </p>
          </div>

          {/* Fórmulas de referencia rápida */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5 text-xs font-mono text-slate-300 space-y-1 shrink-0">
            <div className="flex items-center gap-1.5 text-[11px] font-sans font-semibold text-slate-400 uppercase">
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              Modelo Matemático Activo
            </div>
            <div>
              <TermTooltip term="Q">Q(g)</TermTooltip> = 100·[0.35·n_tam + 0.45·n_brix + 0.20·(1 − n_def)]
            </div>
            <div className="text-slate-400">
              <TermTooltip term="V">V(g)</TermTooltip> = v_tam + 4·v_brix + 3·v_def · Factible ⇔ V(g) = 0
            </div>
          </div>
        </header>

        {/* Barra Superior de Pestañas: Simulador en Vivo vs. Análisis Comparativo y Gráficas */}
        <nav
          aria-label="Vistas principales del sistema"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4"
        >
          <div className="inline-flex rounded-2xl border border-slate-800 bg-slate-900/90 p-1.5 shadow-lg">
            <button
              type="button"
              onClick={() => handleSwitchTab('simulator')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'simulator'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/60'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
            >
              <Activity className="w-4 h-4" />
              Simulador en Vivo
            </button>

            <button
              type="button"
              onClick={() => handleSwitchTab('benchmark')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'benchmark'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/60'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              }`}
            >
              <FlaskConical className="w-4 h-4" />
              Análisis Comparativo y Gráficas
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                  activeTab === 'benchmark'
                    ? 'bg-emerald-950/50 text-emerald-100'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                270 corridas
              </span>
            </button>
          </div>

          <div className="text-xs text-slate-400 font-mono">
            {activeTab === 'simulator'
              ? 'Modo interactivo paso a paso · Plano 2D Calibre × °Brix'
              : 'Protocolo estadístico reproducible · 3 niveles × 3 algoritmos × 30 semillas'}
          </div>
        </nav>

        {activeTab === 'simulator' ? (
          /* Disposición Principal: Configuración (Izquierda) + Métricas y Lienzo 2D (Derecha) */
          <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Columna de Controles */}
            <div className="lg:col-span-4">
              <ControlsPanel
                algorithmId={algorithmId}
                onSelectAlgorithm={handleSelectAlgorithm}
                levelId={levelId}
                onSelectLevel={handleSelectLevel}
                seed={seed}
                onChangeSeed={handleChangeSeed}
                customParams={customParams}
                onChangeCustomParam={handleChangeCustomParam}
                onResetCustomParams={handleResetCustomParams}
                status={status}
                currentGen={activeSnapshot ? activeSnapshot.gen : 0}
                maxGen={maxGen}
                speedGenPerSec={speedGenPerSec}
                onChangeSpeed={setSpeedGenPerSec}
                onRun={handleRun}
                onTogglePause={handleTogglePause}
                onNextStep={handleNextStep}
                onReset={resetPlayback}
              />
            </div>

            {/* Columna de Métricas Separadas + Plano Cartesiano 2D */}
            <div className="lg:col-span-8 space-y-5">
              <MetricsPanel
                algorithmId={algorithmId}
                tAlgMs={runData ? runData.tAlgMs : null}
                tAnimMs={tAnimMs}
                snapshot={activeSnapshot}
                maxGen={maxGen}
                populationSize={customParams.N}
                cumulativeFeasibleCount={activeCumulativeFeasible}
              />

              <ScatterCanvas
                snapshot={activeSnapshot}
                thresholds={thresholds}
                algorithmId={algorithmId}
                status={status}
              />

              {/* Resumen cromosómico de la mejor solución hasta la generación actual */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  {currentLeader ? (
                    currentLeader.feasible ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    )
                  ) : (
                    <Cpu className="w-4 h-4 text-slate-500 shrink-0" />
                  )}

                  <div>
                    <span className="font-semibold text-slate-200">
                      {currentLeader
                        ? `Mejor vector cromosómico (${ALGORITHMS[algorithmId].shortName}, gen. ${activeSnapshot.gen}): `
                        : 'Dominio continuo del cromosoma g = [x_tam, x_brix, x_def]: '}
                    </span>
                    {currentLeader ? (
                      <span className="font-mono text-emerald-300">
                        g* = [{currentLeader.genes[0].toFixed(2)} mm,{' '}
                        {currentLeader.genes[1].toFixed(2)} °Brix,{' '}
                        {currentLeader.genes[2].toFixed(2)} %]
                      </span>
                    ) : (
                      <span className="font-mono text-slate-400">
                        [{GENE_BOUNDS.tam.min}, {GENE_BOUNDS.tam.max}] mm × [
                        {GENE_BOUNDS.brix.min}, {GENE_BOUNDS.brix.max}] °Brix × [
                        {GENE_BOUNDS.def.min}, {GENE_BOUNDS.def.max}] %
                      </span>
                    )}
                  </div>
                </div>

                {currentLeader && (
                  <div className="font-mono text-[11px] flex items-center gap-3 text-slate-300">
                    <span>
                      <TermTooltip term="Q">Q</TermTooltip> = {currentLeader.Q.toFixed(2)}
                    </span>
                    <span>
                      <TermTooltip term="C">C</TermTooltip> = {currentLeader.C.toFixed(2)}
                    </span>
                    <span
                      className={
                        currentLeader.feasible
                          ? 'text-emerald-400 font-semibold'
                          : 'text-red-400 font-semibold'
                      }
                    >
                      {currentLeader.feasible ? (
                        <>
                          FACTIBLE (<TermTooltip term="V">V</TermTooltip> = 0)
                        </>
                      ) : (
                        <>
                          INVIABLE (<TermTooltip term="V">V</TermTooltip> ={' '}
                          {currentLeader.V.toFixed(2)})
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </main>
        ) : (
          <main>
            <BenchmarkView
              benchmarkBundle={benchmarkBundle}
              onSaveBenchmarkBundle={setBenchmarkBundle}
              onEngineStatusChange={setPythonConnected}
            />
          </main>
        )}
      </div>
    </div>
  );
}

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Crosshair, Pin, X, AlertTriangle, CheckCircle2, Award } from 'lucide-react';
import { GENE_BOUNDS } from '../engine/problem.js';
import TermTooltip from './TermTooltip.jsx';

const X_MIN = GENE_BOUNDS.tam.min; // 20 mm
const X_MAX = GENE_BOUNDS.tam.max; // 80 mm
const Y_MIN = GENE_BOUNDS.brix.min; // 5 °Brix
const Y_MAX = GENE_BOUNDS.brix.max; // 16 °Brix

const X_TICKS = [20, 30, 40, 50, 60, 70, 80];
const Y_TICKS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

function sameGenes(a, b, eps = 1e-9) {
  if (!a || !b) return false;
  return (
    Math.abs(a[0] - b[0]) <= eps &&
    Math.abs(a[1] - b[1]) <= eps &&
    Math.abs(a[2] - b[2]) <= eps
  );
}

/**
 * Visualización en Canvas HTML5 2D del espacio proyectado Calibre (mm) vs. Azúcares (°Brix).
 * Renderizado 100% desacoplado del motor algorítmico; recibe únicamente instantáneas precalculadas.
 */
export default function ScatterCanvas({
  snapshot,
  thresholds,
  algorithmId,
  status,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const renderedPointsRef = useRef([]);

  const [canvasSize, setCanvasSize] = useState({ width: 760, height: 480 });
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [pinnedPoint, setPinnedPoint] = useState(null);
  const [pointerPos, setPointerPos] = useState({ x: 0, y: 0 });

  // Limpiar punto fijado si se reinicia la corrida
  useEffect(() => {
    if (!snapshot) {
      setPinnedPoint(null);
      setHoveredPoint(null);
    }
  }, [snapshot]);

  // Observador responsivo del contenedor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(380, Math.min(540, Math.round(width * 0.62)));
      setCanvasSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height }
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Dibujo principal en Canvas 2D con soporte Retina / High-DPI
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const { width, height } = canvasSize;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);

    // Márgenes internos para etiquetas y graduación
    const pad = { top: 28, right: 28, bottom: 54, left: 64 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const toPxX = (tam) => pad.left + ((tam - X_MIN) / (X_MAX - X_MIN)) * plotW;
    const toPxY = (brix) => pad.top + plotH - ((brix - Y_MIN) / (Y_MAX - Y_MIN)) * plotH;

    // 1. Fondo general del lienzo
    ctx.fillStyle = '#020617'; // slate-950
    ctx.fillRect(0, 0, width, height);

    // Fondo del área de graficado
    ctx.fillStyle = '#0f172a'; // slate-900
    ctx.fillRect(pad.left, pad.top, plotW, plotH);

    // 2. Sombreado verde suave de la proyección 2D de la Zona Factible
    const tauTamClamped = Math.max(X_MIN, Math.min(X_MAX, thresholds.tauTam));
    const tauBrixClamped = Math.max(Y_MIN, Math.min(Y_MAX, thresholds.tauBrix));

    const feasX = toPxX(tauTamClamped);
    const feasY = toPxY(Y_MAX);
    const feasW = Math.max(0, toPxX(X_MAX) - feasX);
    const feasH = Math.max(0, toPxY(tauBrixClamped) - feasY);

    if (feasW > 0 && feasH > 0) {
      const grad = ctx.createLinearGradient(feasX, feasY + feasH, feasX + feasW, feasY);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.09)');
      grad.addColorStop(1, 'rgba(34, 197, 94, 0.20)');
      ctx.fillStyle = grad;
      ctx.fillRect(feasX, feasY, feasW, feasH);

      // Etiqueta discreta dentro de la región factible
      if (feasW > 130 && feasH > 32) {
        ctx.save();
        ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(110, 231, 183, 0.85)';
        ctx.textAlign = 'right';
        ctx.fillText(
          `Zona Factible 2D (x_def ≤ ${thresholds.tauDef}%)`,
          pad.left + plotW - 10,
          pad.top + 18
        );
        ctx.restore();
      }
    }

    // 3. Cuadrícula cartesiana graduada
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';

    // Líneas verticales secundarias cada 5 mm
    for (let x = X_MIN; x <= X_MAX; x += 5) {
      const px = toPxX(x);
      ctx.beginPath();
      ctx.moveTo(px, pad.top);
      ctx.lineTo(px, pad.top + plotH);
      ctx.strokeStyle = x % 10 === 0 ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.07)';
      ctx.stroke();
    }

    // Líneas horizontales cada 1 °Brix
    for (const y of Y_TICKS) {
      const py = toPxY(y);
      ctx.beginPath();
      ctx.moveTo(pad.left, py);
      ctx.lineTo(pad.left + plotW, py);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
      ctx.stroke();
    }

    // 4. Líneas punteadas en los umbrales normativos tau_tam y tau_brix
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = '#34d399'; // emerald-400

    // Umbral vertical tau_tam
    ctx.beginPath();
    ctx.moveTo(feasX, pad.top);
    ctx.lineTo(feasX, pad.top + plotH);
    ctx.stroke();

    // Umbral horizontal tau_brix
    const feasBottomY = toPxY(tauBrixClamped);
    ctx.beginPath();
    ctx.moveTo(pad.left, feasBottomY);
    ctx.lineTo(pad.left + plotW, feasBottomY);
    ctx.stroke();
    ctx.restore();

    // Etiquetas de los umbrales sobre el plano
    ctx.save();
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';

    // Etiqueta tau_tam
    const tamLabel = `τ_tam = ${thresholds.tauTam} mm`;
    const tamLabelW = ctx.measureText(tamLabel).width + 12;
    const tamTagX =
      feasX + tamLabelW + 8 < pad.left + plotW ? feasX + 6 : feasX - tamLabelW - 6;
    const tamTagY = pad.top + plotH - 26;
    ctx.fillStyle = 'rgba(6, 78, 59, 0.90)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(tamTagX, tamTagY, tamLabelW, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a7f3d0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tamLabel, tamTagX + 6, tamTagY + 10);

    // Etiqueta tau_brix
    const brixLabel = `τ_brix = ${thresholds.tauBrix} °Brix`;
    const brixLabelW = ctx.measureText(brixLabel).width + 12;
    const brixTagX = pad.left + 8;
    const brixTagY =
      feasBottomY - 26 > pad.top ? feasBottomY - 24 : feasBottomY + 6;
    ctx.fillStyle = 'rgba(6, 78, 59, 0.90)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.6)';
    ctx.beginPath();
    ctx.roundRect(brixTagX, brixTagY, brixLabelW, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a7f3d0';
    ctx.fillText(brixLabel, brixTagX + 6, brixTagY + 10);
    ctx.restore();

    // 5. Marco y graduaciones de ejes
    ctx.strokeStyle = '#334155'; // slate-700
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#94a3b8'; // slate-400

    // Graduación Eje X (20–80 mm)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const x of X_TICKS) {
      const px = toPxX(x);
      ctx.beginPath();
      ctx.moveTo(px, pad.top + plotH);
      ctx.lineTo(px, pad.top + plotH + 5);
      ctx.strokeStyle = '#64748b';
      ctx.stroke();
      ctx.fillText(`${x}`, px, pad.top + plotH + 8);
    }

    // Graduación Eje Y (5–16 °Brix)
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const y of Y_TICKS) {
      const py = toPxY(y);
      ctx.beginPath();
      ctx.moveTo(pad.left - 5, py);
      ctx.lineTo(pad.left, py);
      ctx.strokeStyle = '#64748b';
      ctx.stroke();
      ctx.fillText(`${y}`, pad.left - 9, py);
    }

    // Títulos de los ejes
    ctx.save();
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Calibre — Diámetro Ecuatorial x_tam (mm)', pad.left + plotW / 2, height - 8);

    ctx.translate(16, pad.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'top';
    ctx.fillText('Concentración de Azúcares x_brix (°Brix)', 0, 0);
    ctx.restore();

    // 6. Dibujo de individuos por capas (Rojo -> Amarillo -> Verde brillante con halo blanco)
    const hitPoints = [];

    if (snapshot && Array.isArray(snapshot.population)) {
      const bestFeas = snapshot.bestFeasible;
      const infeasibleList = [];
      const feasibleList = [];
      let bestFeasInPop = false;

      snapshot.population.forEach((ind, idx) => {
        const isBestFeas =
          !bestFeasInPop && bestFeas && (ind === bestFeas || sameGenes(ind.genes, bestFeas.genes));

        if (isBestFeas) {
          bestFeasInPop = true;
          return;
        }

        if (ind.V > 0) {
          infeasibleList.push({ ind, idx });
        } else {
          feasibleList.push({ ind, idx });
        }
      });

      // Capa A: Puntos Rojos (Inviables, V > 0)
      for (const item of infeasibleList) {
        const px = toPxX(item.ind.genes[0]);
        const py = toPxY(item.ind.genes[1]);
        const r = 5.2;

        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444'; // red-500
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.55)';
        ctx.stroke();

        hitPoints.push({
          px,
          py,
          r,
          ind: item.ind,
          idx: item.idx,
          role: 'infeasible',
          isBestFeasible: false,
          isArchivedBest: false,
        });
      }

      // Capa B: Puntos Amarillos (Factibles, V === 0)
      for (const item of feasibleList) {
        const px = toPxX(item.ind.genes[0]);
        const py = toPxY(item.ind.genes[1]);
        const r = 6.0;

        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = '#facc15'; // yellow-400
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#713f12';
        ctx.stroke();

        hitPoints.push({
          px,
          py,
          r,
          ind: item.ind,
          idx: item.idx,
          role: 'feasible',
          isBestFeasible: false,
          isArchivedBest: false,
        });
      }

      // Capa C: Mejor solución factible (Verde brillante con halo blanco)
      if (bestFeas) {
        const px = toPxX(bestFeas.genes[0]);
        const py = toPxY(bestFeas.genes[1]);
        const r = 7.8;

        // Halo exterior difuso blanco/esmeralda
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 15, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(px, py, 11.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.36)';
        ctx.fill();

        // Anillo blanco nítido + núcleo verde brillante
        ctx.shadowColor = 'rgba(255, 255, 255, 0.85)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = '#22c55e'; // green-500 brillante
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();

        hitPoints.push({
          px,
          py,
          r: 10,
          ind: bestFeas,
          idx: bestFeasInPop ? -1 : -2,
          role: 'bestFeasible',
          isBestFeasible: true,
          isArchivedBest: !bestFeasInPop,
        });
      }

      // Resaltado del punto fijado o bajo el cursor
      const activeTarget = hoveredPoint ?? pinnedPoint;
      if (activeTarget) {
        const tx = toPxX(activeTarget.ind.genes[0]);
        const ty = toPxY(activeTarget.ind.genes[1]);

        ctx.save();
        ctx.beginPath();
        ctx.arc(tx, ty, 13, 0, Math.PI * 2);
        ctx.strokeStyle = pinnedPoint ? '#38bdf8' : '#f8fafc';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Mensaje sutil en estado inicial sin corrida activa
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
      ctx.lineWidth = 1;
      const boxW = 330;
      const boxH = 58;
      const bx = pad.left + plotW / 2 - boxW / 2;
      const by = pad.top + plotH / 2 - boxH / 2;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Presione "Ejecutar" o "Paso siguiente" para iniciar', bx + boxW / 2, by + 22);
      ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(
        `Algoritmo ${algorithmId} listo · Región factible sombreada`,
        bx + boxW / 2,
        by + 40
      );
      ctx.restore();
    }

    ctx.restore();
    renderedPointsRef.current = hitPoints;
  }, [canvasSize, snapshot, thresholds, algorithmId, hoveredPoint, pinnedPoint]);

  // Búsqueda espacial inversa en orden de prioridad visual (de arriba hacia abajo)
  const findNearestPoint = useCallback((mouseX, mouseY) => {
    const pts = renderedPointsRef.current;
    let bestMatch = null;
    let minDist = 15; // Radio de captura generoso en px

    for (let i = pts.length - 1; i >= 0; i -= 1) {
      const p = pts[i];
      const dist = Math.hypot(mouseX - p.px, mouseY - p.py);
      if (dist <= Math.max(minDist, p.r + 4)) {
        if (bestMatch === null || dist < minDist) {
          minDist = dist;
          bestMatch = p;
        }
      }
    }
    return bestMatch;
  }, []);

  const handleMouseMove = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    setPointerPos({ x: mx, y: my });

    const match = findNearestPoint(mx, my);
    setHoveredPoint(match);
  };

  const handleMouseLeave = () => {
    setHoveredPoint(null);
  };

  const handleClick = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const match = findNearestPoint(mx, my);
    if (match) {
      setPinnedPoint((prev) =>
        prev && sameGenes(prev.ind.genes, match.ind.genes) ? null : match
      );
    } else {
      setPinnedPoint(null);
    }
  };

  const inspected = hoveredPoint ?? pinnedPoint;
  const inspectedInd = inspected?.ind ?? null;

  // Detectar el caso pedagógico clave: está en el cuadrante 2D verde pero falla por el 3.er gen (defecto %)
  const hiddenThirdGeneFailure =
    inspectedInd &&
    !inspectedInd.feasible &&
    inspectedInd.genes[0] >= thresholds.tauTam &&
    inspectedInd.genes[1] >= thresholds.tauBrix &&
    inspectedInd.genes[2] > thresholds.tauDef;

  // Posicionamiento inteligente del tooltip flotante dentro del lienzo
  const tooltipLeft = hoveredPoint
    ? hoveredPoint.px + 250 > canvasSize.width
      ? Math.max(8, hoveredPoint.px - 242)
      : hoveredPoint.px + 14
    : pointerPos.x;
  const tooltipTop = hoveredPoint
    ? hoveredPoint.py + 165 > canvasSize.height
      ? Math.max(8, hoveredPoint.py - 158)
      : Math.max(8, hoveredPoint.py - 16)
    : pointerPos.y;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 md:p-5 space-y-4 shadow-xl">
      {/* Cabecera y leyenda cromática */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-emerald-400" />
            Espacio Fenotípico 2D — Calibre vs. °Brix
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Pase el cursor o haga clic sobre cualquier individuo para inspeccionar sus 3 genes (
            <code className="text-slate-300">x_tam, x_brix, x_def</code>), calidad{' '}
            <TermTooltip term="Q" className="font-mono text-slate-300">
              Q(g)
            </TermTooltip>{' '}
            y violación{' '}
            <TermTooltip term="V" className="font-mono text-slate-300">
              V(g)
            </TermTooltip>
            .
          </p>
        </div>

        {/* Leyenda obligatoria */}
        <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-950/80 border border-slate-800 px-3 py-2 rounded-xl">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-3 h-3 rounded-full bg-red-500 border border-red-200/50 inline-block" />
            Inviable (V &gt; 0)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="w-3 h-3 rounded-full bg-yellow-400 border border-yellow-900 inline-block" />
            Factible (V = 0)
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
            <span className="w-3.5 h-3.5 rounded-full bg-green-500 border-2 border-white shadow-[0_0_8px_rgba(255,255,255,0.85)] inline-block" />
            Mejor Factible
          </span>
        </div>
      </div>

      {/* Contenedor del Canvas + Tooltip flotante */}
      <div ref={containerRef} className="relative w-full select-none">
        <canvas
          ref={canvasRef}
          style={{ width: `${canvasSize.width}px`, height: `${canvasSize.height}px` }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
          className={`block rounded-xl border border-slate-800/90 ${
            hoveredPoint ? 'cursor-pointer' : 'cursor-crosshair'
          }`}
        />

        {/* Tooltip flotante inmediato al pasar el mouse */}
        {hoveredPoint && inspectedInd && (
          <div
            style={{ left: `${tooltipLeft}px`, top: `${tooltipTop}px` }}
            className="pointer-events-none absolute z-20 w-60 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-sm text-xs space-y-1.5"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-1">
              <span
                className={`font-bold flex items-center gap-1 ${
                  hoveredPoint.isBestFeasible
                    ? 'text-emerald-400'
                    : inspectedInd.feasible
                    ? 'text-yellow-300'
                    : 'text-red-400'
                }`}
              >
                {hoveredPoint.isBestFeasible
                  ? 'Mejor Solución Factible'
                  : inspectedInd.feasible
                  ? 'Factible (V = 0)'
                  : 'Inviable (V > 0)'}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">Clic p/ fijar</span>
            </div>

            <div className="font-mono text-[11px] space-y-0.5 text-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-400">Calibre:</span>
                <span className={inspectedInd.vTam > 0 ? 'text-red-400 font-semibold' : ''}>
                  {inspectedInd.genes[0].toFixed(2)} mm
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Azúcares:</span>
                <span className={inspectedInd.vBrix > 0 ? 'text-red-400 font-semibold' : ''}>
                  {inspectedInd.genes[1].toFixed(2)} °Brix
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Defecto:</span>
                <span className={inspectedInd.vDef > 0 ? 'text-red-400 font-semibold' : ''}>
                  {inspectedInd.genes[2].toFixed(2)} %
                </span>
              </div>
            </div>

            <div className="pt-1 border-t border-slate-800 font-mono text-[11px] flex items-center justify-between">
              <span className="text-emerald-300 font-semibold">
                Q = {inspectedInd.Q.toFixed(2)}
              </span>
              <span
                className={
                  inspectedInd.V === 0 ? 'text-yellow-300 font-semibold' : 'text-red-400 font-semibold'
                }
              >
                V = {inspectedInd.V.toFixed(2)}
              </span>
            </div>

            {hiddenThirdGeneFailure && (
              <div className="text-[10px] leading-snug bg-red-500/15 border border-red-500/30 text-red-200 rounded px-2 py-1">
                En zona 2D válida, pero excede defecto máximo (τ_def = {thresholds.tauDef}%).
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tarjeta detallada de Inspección de Individuo (fijada por clic o activa bajo cursor) */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5">
        {inspectedInd ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {inspected.isBestFeasible ? (
                  <Award className="w-4 h-4 text-emerald-400" />
                ) : inspectedInd.feasible ? (
                  <CheckCircle2 className="w-4 h-4 text-yellow-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400" />
                )}
                <span className="text-xs font-bold text-slate-100">
                  {inspected.isBestFeasible
                    ? inspected.isArchivedBest
                      ? 'Mejor Solución Factible Acumulada (Archivo Histórico)'
                      : 'Mejor Solución Factible Actual (Élite V = 0)'
                    : inspectedInd.feasible
                    ? 'Individuo Factible (Cumple Normativa V = 0)'
                    : 'Individuo Inviable (Incumple Normativa V > 0)'}
                </span>
                {pinnedPoint && !hoveredPoint && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium">
                    <Pin className="w-3 h-3" />
                    Fijado
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400">
                  Hash estado: <strong className="text-slate-200">{inspectedInd.hash}</strong>
                </span>
                {pinnedPoint && (
                  <button
                    type="button"
                    onClick={() => setPinnedPoint(null)}
                    className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                  >
                    <X className="w-3 h-3" />
                    Soltar
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs font-mono">
              <div className="rounded-lg bg-slate-900 border border-slate-800 p-2">
                <div className="text-[10px] text-slate-400">Calibre (≥ {thresholds.tauTam})</div>
                <div
                  className={`font-bold mt-0.5 ${
                    inspectedInd.vTam > 0 ? 'text-red-400' : 'text-slate-100'
                  }`}
                >
                  {inspectedInd.genes[0].toFixed(2)} mm
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-slate-800 p-2">
                <div className="text-[10px] text-slate-400">Azúcares (≥ {thresholds.tauBrix})</div>
                <div
                  className={`font-bold mt-0.5 ${
                    inspectedInd.vBrix > 0 ? 'text-red-400' : 'text-slate-100'
                  }`}
                >
                  {inspectedInd.genes[1].toFixed(2)} °Brix
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-slate-800 p-2">
                <div className="text-[10px] text-slate-400">Defecto (≤ {thresholds.tauDef}%)</div>
                <div
                  className={`font-bold mt-0.5 ${
                    inspectedInd.vDef > 0 ? 'text-red-400' : 'text-slate-100'
                  }`}
                >
                  {inspectedInd.genes[2].toFixed(2)} %
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-slate-800 p-2">
                <div className="text-[10px] text-slate-400">
                  Calidad <TermTooltip term="Q">Q(g)</TermTooltip>
                </div>
                <div className="font-bold text-emerald-400 mt-0.5">
                  {inspectedInd.Q.toFixed(2)}
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-slate-800 p-2">
                <div className="text-[10px] text-slate-400">
                  Violación <TermTooltip term="V">V(g)</TermTooltip>
                </div>
                <div
                  className={`font-bold mt-0.5 ${
                    inspectedInd.V === 0 ? 'text-yellow-300' : 'text-red-400'
                  }`}
                >
                  {inspectedInd.V.toFixed(2)}
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-slate-800 p-2">
                <div className="text-[10px] text-slate-400">
                  {algorithmId === 'AG-E' ? 'Aptitud f_E' : 'Aptitud f_R'}
                </div>
                <div className="font-bold text-sky-300 mt-0.5">
                  {(algorithmId === 'AG-E' ? inspectedInd.fE : inspectedInd.fR).toFixed(2)}
                </div>
              </div>
            </div>

            {hiddenThirdGeneFailure && (
              <div className="text-xs bg-red-500/10 border border-red-500/30 text-red-200 rounded-lg px-3 py-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <span>
                  <strong>Explicación dimensional (3.er gen):</strong> Este punto cae dentro del
                  cuadrante factible 2D (<code className="font-mono">x_tam ≥ τ_tam</code> y{' '}
                  <code className="font-mono">x_brix ≥ τ_brix</code>), pero es{' '}
                  <strong className="text-red-300">inviable (rojo)</strong> porque su daño superficial{' '}
                  <code className="font-mono">x_def = {inspectedInd.genes[2].toFixed(2)}%</code>{' '}
                  rebasa el límite normativo <code className="font-mono">τ_def = {thresholds.tauDef}%</code>{' '}
                  (aportando <code className="font-mono">3·v_def = {(3 * inspectedInd.vDef).toFixed(2)}</code> a{' '}
                  <code className="font-mono">V</code>).
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between text-xs text-slate-400 py-1">
            <span>
              {status === 'idle'
                ? 'Sin individuos en pantalla. Ejecute el algoritmo para poblar el espacio de búsqueda.'
                : 'Tarjeta de inspección lista: pase el mouse o haga clic sobre cualquier punto del plano 2D.'}
            </span>
            {snapshot && (
              <span className="font-mono text-[11px] text-slate-500">
                Población visible: {snapshot.population.length} individuos
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import {
  Play,
  RefreshCw,
  Copy,
  Check,
  Download,
  CheckCircle2,
  XCircle,
  Table2,
  BarChart3,
  LineChart,
  FileSpreadsheet,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { LEVELS } from '../engine/problem.js';
import {
  runVerificationTests,
  runFullBenchmark,
  formatMarkdownTables,
  LEVEL_IDS,
  ALGORITHM_IDS,
} from '../engine/benchmark.js';

const CANVAS_WIDTH = 1600;
const CANVAS_HEIGHT = 1040;
const FONT_IEEE = '"Times New Roman", "Liberation Serif", Georgia, Cambria, serif';

const ALG_STYLES = Object.freeze({
  BA: {
    id: 'BA',
    shortLabel: 'BA',
    legendLabel: 'BA (Búsqueda Aleatoria)',
    fill: 'rgba(220, 38, 38, 0.82)',
    stroke: '#991B1B',
    line: '#DC2626',
    dash: [14, 8],
    marker: 'circle',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
  'AG-E': {
    id: 'AG-E',
    shortLabel: 'AG-E',
    legendLabel: 'AG-E (Penalización Lineal)',
    fill: 'rgba(37, 99, 235, 0.82)',
    stroke: '#1E3A8A',
    line: '#2563EB',
    dash: [18, 7, 5, 7],
    marker: 'square',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  },
  'AG-R': {
    id: 'AG-R',
    shortLabel: 'AG-R',
    legendLabel: 'AG-R (Propuesta Restringida)',
    fill: 'rgba(5, 150, 105, 0.88)',
    stroke: '#064E3B',
    line: '#059669',
    dash: [],
    marker: 'diamond',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
});

const FIGURE_SPECS = Object.freeze([
  {
    id: 'fig3',
    figNumber: 'Fig. 3',
    title: 'Fig. 3. Tiempo medio de búsqueda (t_alg) por nivel y algoritmo',
    yAxisLabel: 'Tiempo medio de búsqueda t_alg (ms)',
    metricKey: 'tAlgMs',
    decimals: 3,
    yTickDecimals: 2,
    filename: 'fig3_tiempo_busqueda_ieee.png',
    caption:
      'Escalabilidad temporal pura del motor algorítmico (aislada de la interfaz gráfica) sobre 30 semillas independientes por celda.',
  },
  {
    id: 'fig4',
    figNumber: 'Fig. 4',
    title: 'Fig. 4. Estados únicos evaluados por nivel y algoritmo',
    yAxisLabel: 'Estados únicos evaluados (celdas discretizadas)',
    metricKey: 'uniqueStates',
    decimals: 1,
    yTickDecimals: 0,
    filename: 'fig4_estados_unicos_ieee.png',
    caption:
      'Exploración efectiva del espacio de búsqueda mediante clave hash discretizada frente al presupuesto máximo N·(T + 1).',
  },
  {
    id: 'fig5',
    figNumber: 'Fig. 5',
    title: 'Fig. 5. Costo C = 100 − Q de la mejor solución por nivel y algoritmo',
    yAxisLabel: 'Costo respecto al óptimo ideal C = 100 − Q',
    metricKey: 'costCValid',
    decimals: 2,
    yTickDecimals: 1,
    filename: 'fig5_costo_solucion_ieee.png',
    caption:
      'Distancia media al óptimo comercial ideal (Q = 100) considerando exclusivamente soluciones normativamente válidas (V = 0).',
  },
]);

/**
 * Calcula una escala vertical académica limpia [0, niceMax] con divisiones uniformes.
 */
function computeNiceScale(rawMax) {
  const safeMax = Number.isFinite(rawMax) && rawMax > 0 ? rawMax * 1.24 : 1;
  const targetTicks = 5;
  const roughStep = safeMax / targetTicks;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const residual = roughStep / magnitude;

  let niceFraction;
  if (residual <= 1) niceFraction = 1;
  else if (residual <= 2) niceFraction = 2;
  else if (residual <= 2.5) niceFraction = 2.5;
  else if (residual <= 5) niceFraction = 5;
  else niceFraction = 10;

  const step = niceFraction * magnitude;
  const max = Math.ceil(safeMax / step) * step;
  const tickCount = Math.round(max / step);
  const ticks = [];
  for (let i = 0; i <= tickCount; i += 1) {
    ticks.push(Number((i * step).toPrecision(10)));
  }

  return { min: 0, max, step, ticks };
}

/**
 * Dibuja un marcador geométrico diferenciable en escala de grises y color (IEEE).
 */
function drawMarker(ctx, shape, x, y, radius, fillColor, strokeColor) {
  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3;

  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  } else if (shape === 'square') {
    ctx.rect(x - radius * 0.9, y - radius * 0.9, radius * 1.8, radius * 1.8);
  } else {
    // Diamante para AG-R
    const r = radius * 1.2;
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Renderiza una figura de escalabilidad lista para publicación IEEE sobre un Canvas blanco.
 */
function renderIEEEFigureCanvas(canvas, spec, benchmarkData, chartMode, includeTitle) {
  if (!canvas || !benchmarkData) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = CANVAS_WIDTH;
  const H = CANVAS_HEIGHT;

  // 1. Fondo blanco opaco garantizado para exportación PNG directa a Word/LaTeX IEEE
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Extraer matriz [levelIndex][algIndex] de estadísticas { mean, std, n }
  const seriesByAlg = {};
  let maxUpper = 0;

  for (const algId of ALGORITHM_IDS) {
    seriesByAlg[algId] = LEVEL_IDS.map((lvlId) => {
      const cell = benchmarkData.cells.find(
        (c) => c.level === lvlId && c.algorithm === algId
      );
      const stat = cell ? cell.tableIII[spec.metricKey] : null;
      if (stat && stat.mean !== null && stat.n > 0) {
        const upper = stat.mean + (stat.std ?? 0);
        if (upper > maxUpper) maxUpper = upper;
      }
      return stat;
    });
  }

  const yScale = computeNiceScale(maxUpper);

  // 2. Encabezado opcional y leyenda superior encajada estilo IEEE
  let legendTop = 34;
  if (includeTitle) {
    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 31px ${FONT_IEEE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(spec.title, W / 2, 28);

    ctx.fillStyle = '#334155';
    ctx.font = `italic 22px ${FONT_IEEE}`;
    ctx.fillText(
      'Protocolo experimental reproducible: 30 semillas por celda (270 corridas) · Media μ ± 1σ',
      W / 2,
      68
    );
    legendTop = 108;
  }

  // Caja de leyenda centrada dinámicamente sobre el área de trazado (cero colisión con datos)
  ctx.font = `22px ${FONT_IEEE}`;
  const swatchW = chartMode === 'bars' ? 30 : 46;
  const swatchTextGap = 12;
  const itemGap = 46;

  const itemMetrics = ALGORITHM_IDS.map((algId) => {
    const st = ALG_STYLES[algId];
    const textW = ctx.measureText(st.legendLabel).width;
    return { algId, st, textW, totalW: swatchW + swatchTextGap + textW };
  });

  const contentW =
    itemMetrics.reduce((acc, it) => acc + it.totalW, 0) +
    itemGap * (itemMetrics.length - 1);
  const legendPadX = 34;
  const legendHeight = 50;
  const legendWidth = contentW + legendPadX * 2;
  const legendLeft = (W - legendWidth) / 2;

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.rect(legendLeft, legendTop, legendWidth, legendHeight);
  ctx.fill();
  ctx.stroke();

  let cursorX = legendLeft + legendPadX;
  const cy = legendTop + legendHeight / 2;

  itemMetrics.forEach(({ st, totalW }) => {
    if (chartMode === 'bars') {
      ctx.fillStyle = st.fill;
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = 2;
      ctx.fillRect(cursorX, cy - 11, swatchW, 22);
      ctx.strokeRect(cursorX, cy - 11, swatchW, 22);
    } else {
      ctx.save();
      ctx.strokeStyle = st.line;
      ctx.lineWidth = 3.5;
      ctx.setLineDash(st.dash);
      ctx.beginPath();
      ctx.moveTo(cursorX, cy);
      ctx.lineTo(cursorX + swatchW, cy);
      ctx.stroke();
      ctx.restore();
      drawMarker(ctx, st.marker, cursorX + swatchW / 2, cy, 8, '#FFFFFF', st.line);
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = `22px ${FONT_IEEE}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.legendLabel, cursorX + swatchW + swatchTextGap, cy + 1);

    cursorX += totalW + itemGap;
  });

  // 3. Geometría del marco cartesiano cerrado (estilo IEEE / MATLAB)
  const plotLeft = 185;
  const plotRight = 1530;
  const plotTop = legendTop + legendHeight + 28;
  const plotBottom = 865;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const valueToY = (val) => {
    const clamped = Math.max(yScale.min, Math.min(yScale.max, val));
    const ratio = (clamped - yScale.min) / (yScale.max - yScale.min || 1);
    return plotBottom - ratio * plotH;
  };

  // Líneas guía horizontales y marcas del eje Y
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (const tickVal of yScale.ticks) {
    const y = valueToY(tickVal);

    // Rejilla horizontal punteada tenue
    if (tickVal > 0 && tickVal < yScale.max) {
      ctx.save();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(plotLeft, y);
      ctx.lineTo(plotRight, y);
      ctx.stroke();
      ctx.restore();
    }

    // Marcas interiores en eje izquierdo y derecho
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotLeft + 9, y);
    ctx.moveTo(plotRight - 9, y);
    ctx.lineTo(plotRight, y);
    ctx.stroke();

    // Etiqueta numérica del eje Y
    const formattedTick =
      spec.yTickDecimals === 0
        ? Math.round(tickVal).toLocaleString('en-US')
        : yScale.step < 0.1
        ? tickVal.toFixed(2)
        : tickVal.toFixed(spec.yTickDecimals);

    ctx.fillStyle = '#0F172A';
    ctx.font = `23px ${FONT_IEEE}`;
    ctx.fillText(formattedTick, plotLeft - 14, y);
  }

  // Centros de los 3 niveles en el eje X
  const groupCenters = LEVEL_IDS.map(
    (_, idx) => plotLeft + ((idx + 0.5) * plotW) / LEVEL_IDS.length
  );

  // Líneas divisorias verticales sutiles entre niveles en modo barras
  if (chartMode === 'bars') {
    ctx.save();
    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < LEVEL_IDS.length; i += 1) {
      const sepX = plotLeft + (i * plotW) / LEVEL_IDS.length;
      ctx.beginPath();
      ctx.moveTo(sepX, plotTop);
      ctx.lineTo(sepX, plotBottom);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Trazado de datos: Barras Agrupadas (±σ) o Curvas de Escalabilidad (±σ)
  if (chartMode === 'bars') {
    const barWidth = 92;
    const barGap = 22;
    const offsets = [-(barWidth + barGap), 0, barWidth + barGap];

    LEVEL_IDS.forEach((lvlId, lvlIdx) => {
      const gx = groupCenters[lvlIdx];

      ALGORITHM_IDS.forEach((algId, algIdx) => {
        const stat = seriesByAlg[algId][lvlIdx];
        const st = ALG_STYLES[algId];
        const bx = gx + offsets[algIdx];

        if (!stat || stat.mean === null || stat.n === 0) {
          ctx.fillStyle = '#64748B';
          ctx.font = `italic 20px ${FONT_IEEE}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText('N/A', bx, plotBottom - 10);
          return;
        }

        const mean = stat.mean;
        const std = stat.std ?? 0;
        const yMean = valueToY(mean);
        const barTop = Math.min(yMean, plotBottom - 4);
        const barH = Math.max(4, plotBottom - barTop);

        // Cuerpo de la barra
        ctx.fillStyle = st.fill;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.rect(bx - barWidth / 2, barTop, barWidth, barH);
        ctx.fill();
        ctx.stroke();

        // Bigotes de desviación estándar muestral (μ ± σ)
        const upperVal = mean + std;
        const lowerVal = Math.max(0, mean - std);
        const yUpper = valueToY(upperVal);
        const yLower = valueToY(lowerVal);

        if (std > 1e-9) {
          const cap = 14;
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(bx, yUpper);
          ctx.lineTo(bx, yLower);
          ctx.moveTo(bx - cap, yUpper);
          ctx.lineTo(bx + cap, yUpper);
          ctx.moveTo(bx - cap, yLower);
          ctx.lineTo(bx + cap, yLower);
          ctx.stroke();
        }

        // Etiqueta numérica exacta de la media μ sobre el bigote superior
        const labelY = Math.max(plotTop + 24, Math.min(barTop, yUpper) - 10);
        ctx.fillStyle = '#0F172A';
        ctx.font = `bold 20px ${FONT_IEEE}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(mean.toFixed(spec.decimals), bx, labelY);
      });
    });
  } else {
    // Modo Curvas de Escalabilidad con desplazamiento horizontal leve para evitar solapamiento en 0.00
    const dodgeOffsets = [-26, 0, 26];

    // Primero líneas conectoras
    ALGORITHM_IDS.forEach((algId, algIdx) => {
      const st = ALG_STYLES[algId];
      const pts = [];
      LEVEL_IDS.forEach((_, lvlIdx) => {
        const stat = seriesByAlg[algId][lvlIdx];
        if (stat && stat.mean !== null && stat.n > 0) {
          pts.push({
            x: groupCenters[lvlIdx] + dodgeOffsets[algIdx],
            y: valueToY(stat.mean),
            stat,
          });
        }
      });

      if (pts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = st.line;
        ctx.lineWidth = algId === 'AG-R' ? 4.2 : 3.4;
        ctx.setLineDash(st.dash);
        ctx.beginPath();
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    });

    // Luego barras de error, marcadores geométricos y etiquetas
    ALGORITHM_IDS.forEach((algId, algIdx) => {
      const st = ALG_STYLES[algId];

      LEVEL_IDS.forEach((_, lvlIdx) => {
        const stat = seriesByAlg[algId][lvlIdx];
        if (!stat || stat.mean === null || stat.n === 0) return;

        const px = groupCenters[lvlIdx] + dodgeOffsets[algIdx];
        const py = valueToY(stat.mean);
        const std = stat.std ?? 0;
        const yUpper = valueToY(stat.mean + std);
        const yLower = valueToY(Math.max(0, stat.mean - std));

        if (std > 1e-9) {
          const cap = 10;
          ctx.strokeStyle = st.stroke;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(px, yUpper);
          ctx.lineTo(px, yLower);
          ctx.moveTo(px - cap, yUpper);
          ctx.lineTo(px + cap, yUpper);
          ctx.moveTo(px - cap, yLower);
          ctx.lineTo(px + cap, yLower);
          ctx.stroke();
        }

        drawMarker(ctx, st.marker, px, py, 9.5, '#FFFFFF', st.line);

        const labelY = Math.max(plotTop + 24, yUpper - 14);
        ctx.fillStyle = st.stroke;
        ctx.font = `bold 19px ${FONT_IEEE}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(stat.mean.toFixed(spec.decimals), px, labelY);
      });
    });
  }

  // 5. Marco rectangular cerrado del plano (encima de barras para bordes nítidos)
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(plotLeft, plotTop, plotW, plotH);

  // Marcas y etiquetas del eje X por nivel de dificultad
  LEVEL_IDS.forEach((lvlId, idx) => {
    const lvl = LEVELS[lvlId];
    const gx = groupCenters[idx];

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, plotBottom);
    ctx.lineTo(gx, plotBottom - 9);
    ctx.moveTo(gx, plotTop);
    ctx.lineTo(gx, plotTop + 9);
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = `bold 24px ${FONT_IEEE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`Nivel ${lvl.id} (${lvl.name})`, gx, plotBottom + 16);

    ctx.fillStyle = '#334155';
    ctx.font = `20px ${FONT_IEEE}`;
    ctx.fillText(
      `N=${lvl.N}, T=${lvl.T} (${lvl.maxEvaluations.toLocaleString('en-US')} evals)`,
      gx,
      plotBottom + 47
    );
  });

  // Título del eje X
  ctx.fillStyle = '#0F172A';
  ctx.font = `bold 25px ${FONT_IEEE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(
    'Nivel de Dificultad Normativa y Presupuesto de Evaluaciones',
    (plotLeft + plotRight) / 2,
    plotBottom + 92
  );

  // Título rotado del eje Y
  ctx.save();
  ctx.translate(54, (plotTop + plotBottom) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#0F172A';
  ctx.font = `bold 26px ${FONT_IEEE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(spec.yAxisLabel, 0, 0);
  ctx.restore();

  ctx.restore();
}

/**
 * Formatea media ± desviación estándar muestral para celdas de la interfaz.
 */
function fmtCellStat(stat, decimals = 2) {
  if (!stat || stat.mean === null || stat.n === 0) {
    return 'N/A';
  }
  return `${stat.mean.toFixed(decimals)} ± ${stat.std.toFixed(decimals)}`;
}

/**
 * Construye versión en texto plano tabulado (TSV) para pegar en procesadores de texto / hojas de cálculo.
 */
function formatPlainTextTables(benchmarkData) {
  const t3Header = [
    'Tabla III. Desempeño de búsqueda y calidad comercial (30 corridas por celda, μ ± σ)',
    ['Nivel', 'Algoritmo', 't_alg (ms)', 'Estados únicos', 'Q mejor (válidas)', 'Costo C = 100 - Q'].join('\t'),
  ];

  const t4Header = [
    'Tabla IV. Cumplimiento normativo y violaciones medias (30 corridas por celda, μ ± σ)',
    [
      'Nivel',
      'Algoritmo',
      'Corridas válidas (%)',
      'Individuos factibles (%)',
      'Violación calibre (mm)',
      'Violación defecto (%)',
    ].join('\t'),
  ];

  const rows3 = [];
  const rows4 = [];

  for (const cell of benchmarkData.cells) {
    const lvl = `${cell.level} (${cell.levelName})`;
    const t3 = cell.tableIII;
    const t4 = cell.tableIV;

    rows3.push(
      [
        lvl,
        cell.algorithm,
        fmtCellStat(t3.tAlgMs, 3),
        fmtCellStat(t3.uniqueStates, 1),
        fmtCellStat(t3.bestQValid, 2),
        fmtCellStat(t3.costCValid, 2),
      ].join('\t')
    );

    rows4.push(
      [
        lvl,
        cell.algorithm,
        `${t4.validRunsPct.toFixed(1)}% (${t4.validRunsCount}/${cell.totalRuns})`,
        fmtCellStat(t4.feasiblePct, 2),
        fmtCellStat(t4.violTamMm, 2),
        fmtCellStat(t4.violDefPct, 2),
      ].join('\t')
    );
  }

  return `${t3Header.concat(rows3).join('\n')}\n\n${t4Header.concat(rows4).join('\n')}`;
}

/**
 * Copia texto al portapapeles con respaldo seguro para entornos restringidos.
 */
async function copyToClipboardSafe(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Continúa hacia el respaldo clásico con textarea
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}

/**
 * Tarjeta individual de figura IEEE con Canvas de fondo blanco y descarga directa en PNG.
 */
function IEEEFigureCard({ spec, benchmarkData, chartMode, includeTitle }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!benchmarkData || !canvasRef.current) return;
    renderIEEEFigureCanvas(canvasRef.current, spec, benchmarkData, chartMode, includeTitle);
  }, [benchmarkData, spec, chartMode, includeTitle]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = spec.filename;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl flex flex-col justify-between space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 mb-1.5">
            {spec.figNumber} · Formato IEEE (1600×1040 px)
          </span>
          <h3 className="text-base font-bold text-white">{spec.title}</h3>
          <p className="text-xs text-slate-400 mt-0.5">{spec.caption}</p>
        </div>
      </div>

      {/* Contenedor con marco claro para previsualizar exactamente el recorte blanco IEEE */}
      <div className="rounded-xl overflow-hidden border border-slate-700 bg-white p-1.5 shadow-inner">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="w-full h-auto block bg-white rounded-lg"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-[11px] font-mono text-slate-400">
          Archivo: <code className="text-slate-200">{spec.filename}</code>
        </span>
        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-semibold transition-colors shadow-md shadow-emerald-950/50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Descargar PNG
        </button>
      </div>
    </article>
  );
}

/**
 * Módulo 3: Panel de Experimentos (270 corridas reproducibles) y Gráficas de Escalabilidad IEEE.
 */
export default function BenchmarkView({
  benchmarkBundle,
  onSaveBenchmarkBundle,
}) {
  const [isRunning, setIsRunning] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [chartMode, setChartMode] = useState('bars'); // 'bars' | 'lines'
  const [includeTitleInPng, setIncludeTitleInPng] = useState(true);
  const benchTimerRef = useRef(null);

  useEffect(
    () => () => {
      if (benchTimerRef.current !== null) {
        clearTimeout(benchTimerRef.current);
      }
    },
    []
  );

  const executeBenchmarkInBrowser = useCallback(() => {
    if (benchTimerRef.current !== null) {
      clearTimeout(benchTimerRef.current);
    }
    setIsRunning(true);
    // Cede un fotograma al navegador para pintar el estado "Ejecutando..." y luego
    // corre las 270 corridas de forma aislada y síncrona sin interferencia del DOM en t_alg.
    benchTimerRef.current = setTimeout(() => {
      benchTimerRef.current = null;
      const verification = runVerificationTests();
      const data = runFullBenchmark();
      onSaveBenchmarkBundle({
        verification,
        data,
        executedAt: new Date().toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      });
      setIsRunning(false);
    }, 35);
  }, [onSaveBenchmarkBundle]);

  // Ejecución inicial automática al abrir la vista por primera vez si aún no hay resultados en memoria
  const didAutoRunRef = useRef(false);
  useEffect(() => {
    if (!benchmarkBundle && !didAutoRunRef.current) {
      didAutoRunRef.current = true;
      executeBenchmarkInBrowser();
    }
  }, [benchmarkBundle, executeBenchmarkInBrowser]);

  const markdownBundle = useMemo(() => {
    if (!benchmarkBundle?.data) return null;
    return formatMarkdownTables(benchmarkBundle.data);
  }, [benchmarkBundle]);

  const plainTextTables = useMemo(() => {
    if (!benchmarkBundle?.data) return '';
    return formatPlainTextTables(benchmarkBundle.data);
  }, [benchmarkBundle]);

  const handleCopy = async (key, content) => {
    if (!content) return;
    const ok = await copyToClipboardSafe(content);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    }
  };

  const benchmarkData = benchmarkBundle?.data ?? null;
  const verification = benchmarkBundle?.verification ?? null;

  return (
    <div className="space-y-6">
      {/* Cabecera de Control del Protocolo de 270 Corridas */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 md:p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Sparkles className="w-4 h-4" />
              Protocolo Experimental Reproducible · Mulberry32 + Box-Muller
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-white">
              Banco de Pruebas de 270 Corridas y Gráficas de Escalabilidad IEEE
            </h2>
            <p className="text-sm text-slate-400 max-w-3xl">
              Evalúa en el navegador los <strong className="text-slate-200">3 niveles de dificultad</strong> ×{' '}
              <strong className="text-slate-200">3 algoritmos (BA, AG-E, AG-R)</strong> ×{' '}
              <strong className="text-slate-200">30 semillas deterministas (1 a 30)</strong> directamente mediante{' '}
              <code className="text-emerald-300 font-mono text-xs">src/engine/benchmark.js</code>, cronometrando{' '}
              <code className="text-emerald-300 font-mono text-xs">t_alg</code> sin intervención del DOM.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isRunning}
              onClick={executeBenchmarkInBrowser}
              className={`inline-flex items-center gap-2.5 px-5 py-3 rounded-xl font-semibold text-sm transition-all shadow-lg cursor-pointer ${
                isRunning
                  ? 'bg-slate-800 text-slate-400 border border-slate-700 cursor-wait'
                  : 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white shadow-emerald-950/60'
              }`}
            >
              {isRunning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                  Ejecutando 270 corridas...
                </>
              ) : benchmarkData ? (
                <>
                  <RefreshCw className="w-4 h-4" />
                  Ejecutar 270 Corridas (Semillas 1–30)
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Ejecutar 270 Corridas (Semillas 1–30)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Cinta de Estado de Ejecución y las 3 Comprobaciones Obligatorias */}
        {benchmarkData && verification && (
          <div className="mt-5 pt-5 border-t border-slate-800/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold text-slate-200">
                  Verificación obligatoria del protocolo:
                </span>
                <span
                  className={
                    verification.allPassed
                      ? 'text-emerald-400 font-mono font-semibold'
                      : 'text-red-400 font-mono font-semibold'
                  }
                >
                  {verification.allPassed ? '3/3 PRUEBAS SUPERADAS' : 'ERROR EN VERIFICACIÓN'}
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                Tiempo total lote ({benchmarkData.protocol.totalRuns} corridas):{' '}
                <span className="text-emerald-300 font-semibold">
                  {benchmarkData.protocol.totalBenchMs.toFixed(1)} ms
                </span>{' '}
                · Hora: {benchmarkBundle.executedAt}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {verification.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs flex items-start gap-2.5"
                >
                  {chk.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-200">{chk.name}</div>
                    <div className="text-[11px] text-slate-400 font-mono truncate" title={chk.detail}>
                      {chk.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Estado de carga inicial */}
      {!benchmarkData && isRunning && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-12 text-center space-y-3">
          <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin mx-auto" />
          <div className="text-base font-semibold text-white">
            Calculando las 270 corridas experimentales en el motor puro...
          </div>
          <p className="text-xs text-slate-400">
            3 niveles × 3 algoritmos × 30 semillas (778,000+ genes evaluados sin intervención del DOM).
          </p>
        </div>
      )}

      {benchmarkData && markdownBundle && (
        <>
          {/* Sección de Tablas Experimentales III y IV */}
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Table2 className="w-5 h-5 text-emerald-400" />
                <h3 className="text-lg font-bold text-white">
                  Resultados Estadísticos del Artículo (Media μ ± Desviación Estándar Muestral σ)
                </h3>
              </div>

              {/* Botones para copiar Tablas III y IV en Markdown o Texto tabulado */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCopy('all_md', markdownBundle.combined)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {copiedKey === 'all_md' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ¡Markdown copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar Tablas III y IV (Markdown)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy('all_tsv', plainTextTables)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {copiedKey === 'all_tsv' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ¡Texto tabulado copiado!
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
                      Copiar Tablas (Texto / TSV)
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Tabla III */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-lg">
              <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Tabla III. Desempeño de búsqueda y calidad comercial (30 corridas por celda, μ ± σ)
                  </h4>
                  <p className="text-xs text-slate-400">
                    <code className="text-slate-300">Q mejor</code> y{' '}
                    <code className="text-slate-300">Costo C = 100 − Q</code> se calculan exclusivamente sobre corridas normativamente válidas (<code className="text-emerald-300">V = 0</code>).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('t3_md', markdownBundle.tableIII)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors cursor-pointer"
                >
                  {copiedKey === 't3_md' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copiada
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar Tabla III
                    </>
                  )}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-300 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-semibold">Nivel</th>
                      <th className="py-3 px-4 font-semibold">Algoritmo</th>
                      <th className="py-3 px-4 font-semibold text-right">t_alg (ms)</th>
                      <th className="py-3 px-4 font-semibold text-right">Estados únicos</th>
                      <th className="py-3 px-4 font-semibold text-right">Q mejor (válidas)</th>
                      <th className="py-3 px-4 font-semibold text-right">Costo C = 100 − Q</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {benchmarkData.cells.map((cell, idx) => {
                      const st = ALG_STYLES[cell.algorithm];
                      const isGroupStart = idx % 3 === 0 && idx > 0;
                      const isAGR = cell.algorithm === 'AG-R';
                      return (
                        <tr
                          key={`t3-${cell.level}-${cell.algorithm}`}
                          className={`${isGroupStart ? 'border-t-2 border-slate-700' : ''} ${
                            isAGR ? 'bg-emerald-950/15' : 'hover:bg-slate-800/40'
                          } transition-colors`}
                        >
                          <td className="py-2.5 px-4 font-sans text-slate-200 font-medium">
                            Nivel {cell.level} ({cell.levelName})
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${st.badgeClass}`}
                            >
                              {cell.algorithm}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-200">
                            {fmtCellStat(cell.tableIII.tAlgMs, 3)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-200">
                            {fmtCellStat(cell.tableIII.uniqueStates, 1)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-emerald-300">
                            {fmtCellStat(cell.tableIII.bestQValid, 2)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-sky-300">
                            {fmtCellStat(cell.tableIII.costCValid, 2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tabla IV */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-lg">
              <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Tabla IV. Cumplimiento normativo y violaciones medias (30 corridas por celda, μ ± σ)
                  </h4>
                  <p className="text-xs text-slate-400">
                    Porcentaje de individuos factibles en la población final (o total de muestras en <code className="text-slate-300">BA</code>) y violaciones residuales por atributo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('t4_md', markdownBundle.tableIV)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors cursor-pointer"
                >
                  {copiedKey === 't4_md' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copiada
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar Tabla IV
                    </>
                  )}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-300 uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-semibold">Nivel</th>
                      <th className="py-3 px-4 font-semibold">Algoritmo</th>
                      <th className="py-3 px-4 font-semibold text-right">Corridas válidas (%)</th>
                      <th className="py-3 px-4 font-semibold text-right">Individuos factibles (%)</th>
                      <th className="py-3 px-4 font-semibold text-right">Violación media calibre (mm)</th>
                      <th className="py-3 px-4 font-semibold text-right">Violación media defecto (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {benchmarkData.cells.map((cell, idx) => {
                      const st = ALG_STYLES[cell.algorithm];
                      const isGroupStart = idx % 3 === 0 && idx > 0;
                      const isAGR = cell.algorithm === 'AG-R';
                      const t4 = cell.tableIV;
                      return (
                        <tr
                          key={`t4-${cell.level}-${cell.algorithm}`}
                          className={`${isGroupStart ? 'border-t-2 border-slate-700' : ''} ${
                            isAGR ? 'bg-emerald-950/15' : 'hover:bg-slate-800/40'
                          } transition-colors`}
                        >
                          <td className="py-2.5 px-4 font-sans text-slate-200 font-medium">
                            Nivel {cell.level} ({cell.levelName})
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${st.badgeClass}`}
                            >
                              {cell.algorithm}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right text-emerald-300 font-semibold">
                            {t4.validRunsPct.toFixed(1)}% ({t4.validRunsCount}/{cell.totalRuns})
                          </td>
                          <td className="py-2.5 px-4 text-right text-yellow-300">
                            {fmtCellStat(t4.feasiblePct, 2)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-200">
                            {fmtCellStat(t4.violTamMm, 2)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-200">
                            {fmtCellStat(t4.violDefPct, 2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Sección de Gráficas de Escalabilidad en Canvas (Figs. 3, 4 y 5) */}
          <section className="space-y-4 pt-2">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-400" />
                  Gráficas de Escalabilidad para Artículo IEEE (Figs. 3, 4 y 5)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Renderizadas en HTML5 Canvas sobre fondo blanco puro (<code className="text-slate-300">#FFFFFF</code>) y tipografía académica serif en alta resolución listas para insertar en el documento IEEE.
                </p>
              </div>

              {/* Controles de presentación del lienzo IEEE */}
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 bg-slate-900 border border-slate-800 px-3 py-2 rounded-xl cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeTitleInPng}
                    onChange={(e) => setIncludeTitleInPng(e.target.checked)}
                    className="rounded border-slate-600 text-emerald-500 focus:ring-emerald-500 bg-slate-800"
                  />
                  Incluir encabezado dentro del PNG
                </label>

                <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
                  <button
                    type="button"
                    onClick={() => setChartMode('bars')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      chartMode === 'bars'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    Barras Agrupadas (±σ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('lines')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      chartMode === 'lines'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <LineChart className="w-3.5 h-3.5" />
                    Curvas con Marcadores (±σ)
                  </button>
                </div>
              </div>
            </div>

            {/* Cuadrícula de Figuras IEEE: Fig. 3 y Fig. 4 arriba, Fig. 5 centrada / ancho completo */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <IEEEFigureCard
                spec={FIGURE_SPECS[0]}
                benchmarkData={benchmarkData}
                chartMode={chartMode}
                includeTitle={includeTitleInPng}
              />
              <IEEEFigureCard
                spec={FIGURE_SPECS[1]}
                benchmarkData={benchmarkData}
                chartMode={chartMode}
                includeTitle={includeTitleInPng}
              />
              <div className="xl:col-span-2 xl:max-w-[calc(50%-0.75rem)] xl:mx-auto w-full">
                <IEEEFigureCard
                  spec={FIGURE_SPECS[2]}
                  benchmarkData={benchmarkData}
                  chartMode={chartMode}
                  includeTitle={includeTitleInPng}
                />
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

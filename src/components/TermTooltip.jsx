import React, { useState, useRef, useId, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

/**
 * Glosario técnico centralizado del sistema de optimización con restricciones.
 */
export const GLOSSARY_TERMS = Object.freeze({
  Q: {
    symbol: 'Q(g)',
    definition:
      'Calidad comercial ponderada (0 a 100) basada en calibre, °Brix y ausencia de defectos.',
  },
  C: {
    symbol: 'C = 100 − Q',
    definition:
      'Costo o distancia respecto al perfil ideal (0 es el óptimo).',
  },
  V: {
    symbol: 'V(g)',
    definition:
      'Violación normativa acumulada; vale 0 cuando el fruto cumple las 3 restricciones.',
  },
  t_alg: {
    symbol: 't_alg',
    definition:
      'Tiempo puro de cómputo del algoritmo en milisegundos, aislado de la animación.',
  },
  t_anim: {
    symbol: 't_anim',
    definition:
      'Tiempo de reproducción visual en pantalla, medido por separado.',
  },
  mu_sigma: {
    symbol: 'μ ± σ',
    definition:
      'Media aritmética y desviación estándar muestral sobre las 30 semillas.',
  },
  taus: {
    symbol: 'τ_tam, τ_brix, τ_def',
    definition:
      'Umbrales normativos mínimos de calibre (mm), dulzor (°Brix) y límite máximo de defecto (%).',
  },
  tau_tam: {
    symbol: 'τ_tam',
    definition:
      'Umbral normativo mínimo de calibre ecuatorial (mm); junto con τ_brix y τ_def define la región factible.',
  },
  tau_brix: {
    symbol: 'τ_brix',
    definition:
      'Umbral normativo mínimo de dulzor (°Brix); junto con τ_tam y τ_def define la región factible.',
  },
  tau_def: {
    symbol: 'τ_def',
    definition:
      'Límite normativo máximo de defecto superficial (%); junto con τ_tam y τ_brix define la región factible.',
  },
  ALGS: {
    symbol: 'BA, AG-E, AG-R',
    definition:
      'Búsqueda Aleatoria, Algoritmo Genético Estándar (penalización lineal sin elitismo) y Algoritmo Genético Restringido (penalización cuadrática con elitismo factible).',
  },
  BA: {
    symbol: 'BA — Búsqueda Aleatoria',
    definition:
      'Muestreo uniforme independiente sin operadores evolutivos; conserva el mejor individuo factible hallado.',
  },
  'AG-E': {
    symbol: 'AG-E — Algoritmo Genético Estándar',
    definition:
      'Algoritmo Genético Estándar con penalización lineal (f_E = Q − V) y reemplazo generacional sin elitismo.',
  },
  'AG-R': {
    symbol: 'AG-R — Algoritmo Genético Restringido',
    definition:
      'Algoritmo Genético Restringido con penalización cuadrática severa para inviables y elitismo factible estricto.',
  },
  Mulberry32: {
    symbol: 'Mulberry32',
    definition:
      'Generador pseudoaleatorio determinista que garantiza resultados reproducibles con la misma semilla.',
  },
});

/**
 * Envuelve un símbolo o sigla técnica con un subrayado punteado discreto y muestra
 * una tarjeta flotante limpia al pasar el cursor o enfocar con teclado.
 */
export default function TermTooltip({
  term,
  symbol,
  definition,
  children,
  className = '',
  focusable = true,
}) {
  const entry = term ? GLOSSARY_TERMS[term] : null;
  const resolvedSymbol = symbol ?? entry?.symbol ?? '';
  const resolvedDefinition = definition ?? entry?.definition ?? '';

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, placement: 'top' });
  const triggerRef = useRef(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 280;
    const halfW = tooltipWidth / 2;
    const viewportW = window.innerWidth;
    const margin = 12;

    const rawCenter = rect.left + rect.width / 2;
    const clampedCenter = Math.max(
      margin + halfW,
      Math.min(viewportW - margin - halfW, rawCenter)
    );

    const placeBelow = rect.top < 110;
    setCoords({
      left: clampedCenter,
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placement: placeBelow ? 'bottom' : 'top',
    });
  }, []);

  const show = useCallback(() => {
    updatePosition();
    setOpen(true);
  }, [updatePosition]);

  const hide = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const handleScrollOrResize = () => updatePosition();
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updatePosition]);

  if (!resolvedDefinition) {
    return <span className={className}>{children}</span>;
  }

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={focusable ? 0 : undefined}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className={`underline decoration-dotted decoration-slate-400/45 underline-offset-[3px] hover:decoration-emerald-400/80 focus:outline-none focus-visible:decoration-emerald-400 focus-visible:text-emerald-200 cursor-help transition-colors ${className}`}
      >
        {children}
      </span>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform:
                coords.placement === 'top'
                  ? 'translate(-50%, -100%)'
                  : 'translate(-50%, 0)',
            }}
            className="pointer-events-none fixed z-[100] w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-700/90 bg-slate-950/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md text-left normal-case tracking-normal font-sans"
          >
            {resolvedSymbol && (
              <div className="text-[11px] font-mono font-semibold text-emerald-300 mb-0.5">
                {resolvedSymbol}
              </div>
            )}
            <p className="text-xs font-normal leading-relaxed text-slate-200">
              {resolvedDefinition}
            </p>
          </div>,
          document.body
        )}
    </>
  );
}

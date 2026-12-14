import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { buildStopCurvePath, stopCurveEase, type CurveKey, type StopCurveParams } from '@engine/index';
import { matchesQuery, usePanel } from '../ui/panelContext';

/* Curve space: x = share of the landing time (0..1), y = share of the way to the row (0..MAX_Y). */
const MAX_Y = 1.35;
const LIMITS = {
  landTime: [0.15, 0.85],
  peakTime: [0.2, 0.95],
  overshoot: [0, 0.3],
} as const;

const KEY_LABEL: Record<CurveKey, string> = {
  standard: 'Standard',
  fast: 'Fast',
  turbo: 'Turbo',
  small: 'Hold cells',
  stretch: 'After anticipation',
};

const clamp = (v: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, v));
const round = (v: number) => Math.round(v * 1000) / 1000;
const pct = (v: number) => `${Math.round(v * 100)}%`;

interface Frame {
  readonly w: number;
  readonly h: number;
  readonly pad: number;
}

const toSvg = (f: Frame, x: number, y: number) => ({
  x: f.pad + x * (f.w - f.pad * 2),
  y: f.h - f.pad - (y / MAX_Y) * (f.h - f.pad * 2),
});

const fromSvg = (f: Frame, sx: number, sy: number) => ({
  x: (sx - f.pad) / (f.w - f.pad * 2),
  y: ((f.h - f.pad - sy) / (f.h - f.pad * 2)) * MAX_Y,
});

/** Maps every "x,y" pair of a curve path into the frame. */
function pathToSvg(f: Frame, path: string): string {
  return path.replace(/(-?\d*\.?\d+),(-?\d*\.?\d+)/g, (_, x: string, y: string) => {
    const p = toSvg(f, Number(x), Number(y));
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  });
}

/* ------------------------------------------------------------------ compact row */

const THUMB: Frame = { w: 120, h: 56, pad: 6 };

function Thumb({ path }: { path: string }) {
  const target = toSvg(THUMB, 0, 1).y;
  return (
    <svg className="curve-thumb" viewBox={`0 0 ${THUMB.w} ${THUMB.h}`} aria-hidden>
      <line x1={THUMB.pad} x2={THUMB.w - THUMB.pad} y1={target} y2={target} className="curve-target" />
      <path d={pathToSvg(THUMB, path)} className="curve-current" />
    </svg>
  );
}

/* ------------------------------------------------------------------ editor */

const BIG: Frame = { w: 360, h: 210, pad: 18 };

type Handle = 'land' | 'peak';

interface CurveEditorProps {
  readonly curveKey: CurveKey;
  readonly params: StopCurveParams;
  readonly defaults: StopCurveParams;
  /** Every curve of the config, for the comparison picker. */
  readonly all: Readonly<Record<CurveKey, StopCurveParams>>;
  /** Real landing time of the first reel, seconds (from the animation params cache). */
  readonly durationSec: number;
  readonly onChange: (patch: Partial<StopCurveParams>) => void;
}

/**
 * Landing curve as a compact row that opens into an editor: drag the two handles on the chart,
 * compare with the default or another speed, and watch both play side by side.
 */
export function CurveEditor({ curveKey, params, defaults, all, durationSec, onChange }: CurveEditorProps) {
  const { highlight, query } = usePanel();
  const [copied, setCopied] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [compareWith, setCompareWith] = useState<'default' | CurveKey | 'none'>('default');
  const [slow, setSlow] = useState(true);
  const [drag, setDrag] = useState<Handle | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const path = buildStopCurvePath(params);
  const compareParams = compareWith === 'none' ? null : compareWith === 'default' ? defaults : all[compareWith];
  const comparePath = compareParams ? buildStopCurvePath(compareParams) : null;
  const compareLabel = compareWith === 'default' ? `Default ${KEY_LABEL[curveKey].toLowerCase()}` : compareWith === 'none' ? '' : KEY_LABEL[compareWith];

  const summary = params.overshoot < 0.001 ? 'no bounce' : `bounce ${pct(params.overshoot)} · touches the row at ${pct(params.landTime)}`;

  const copy = () => {
    const done = navigator.clipboard?.writeText(path);
    if (!done) return setCopied('Clipboard is not available');
    done.then(
      () => setCopied('Copied'),
      () => setCopied('Clipboard is not available'),
    );
  };

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 1500);
    return () => window.clearTimeout(id);
  }, [copied]);

  /* -------- handles: pointer and keyboard */

  const land = toSvg(BIG, params.landTime, 1);
  const peak = toSvg(BIG, Math.max(params.peakTime, params.landTime + 0.06), 1 + params.overshoot);

  const applyPointer = (handle: Handle, e: ReactPointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * BIG.w;
    const sy = ((e.clientY - rect.top) / rect.height) * BIG.h;
    const p = fromSvg(BIG, sx, sy);
    if (handle === 'land') onChange({ landTime: round(clamp(p.x, LIMITS.landTime)) });
    else onChange({ peakTime: round(clamp(p.x, LIMITS.peakTime)), overshoot: round(clamp(p.y - 1, LIMITS.overshoot)) });
  };

  const onHandleKey = (handle: Handle, e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
    const dy = e.key === 'ArrowUp' ? step / 2 : e.key === 'ArrowDown' ? -step / 2 : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    if (handle === 'land') {
      if (dx) onChange({ landTime: round(clamp(params.landTime + dx, LIMITS.landTime)) });
    } else {
      onChange({
        ...(dx ? { peakTime: round(clamp(params.peakTime + dx, LIMITS.peakTime)) } : {}),
        ...(dy ? { overshoot: round(clamp(params.overshoot + dy, LIMITS.overshoot)) } : {}),
      });
    }
  };

  if (!matchesQuery(query, 'landing curve bounce overshoot peak land time customease ease path')) return null;

  const handleProps = (handle: Handle) => ({
    tabIndex: 0,
    role: 'slider',
    className: `curve-handle${drag === handle ? ' dragging' : ''}`,
    onPointerDown: (e: ReactPointerEvent<SVGCircleElement>) => {
      e.preventDefault();
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      setDrag(handle);
    },
    onPointerMove: (e: ReactPointerEvent<SVGCircleElement>) => {
      if (drag === handle) applyPointer(handle, e);
    },
    onPointerUp: () => setDrag(null),
    onPointerCancel: () => setDrag(null),
    onKeyDown: (e: ReactKeyboardEvent<SVGCircleElement>) => onHandleKey(handle, e),
  });

  return (
    <div className="curve-editor" onMouseEnter={() => highlight({ kind: 'reels' })} onMouseLeave={() => highlight(null)}>
      <button type="button" className="curve-row" aria-expanded={open} aria-controls="curve-editor-body" onClick={() => setOpen((o) => !o)}>
        <Thumb path={path} />
        <span className="curve-row-text">
          <b>Landing curve ({KEY_LABEL[curveKey].toLowerCase()})</b>
          <span>{summary}</span>
        </span>
        <span className="curve-row-action">{open ? 'Close' : 'Edit'}</span>
      </button>

      {open && (
        <div className="curve-body" id="curve-editor-body">
          <p className="field-help">
            Drag the dots: the first sets when the symbol touches its row, the second how high and when it bounces. Arrow keys work too
            (Shift = bigger steps).
          </p>
          <svg
            ref={svgRef}
            className="curve-chart"
            viewBox={`0 0 ${BIG.w} ${BIG.h}`}
            role="group"
            aria-label="Landing curve editor: position over time, 1 = the target row"
          >
            <line x1={BIG.pad} x2={BIG.w - BIG.pad} y1={land.y} y2={land.y} className="curve-target" />
            <text x={BIG.pad + 2} y={land.y - 6} className="curve-axis">
              row
            </text>
            <text x={BIG.w - BIG.pad} y={BIG.h - 4} className="curve-axis" textAnchor="end">
              time →
            </text>
            {comparePath && <path d={pathToSvg(BIG, comparePath)} className="curve-compare" />}
            <path d={pathToSvg(BIG, path)} className="curve-current" />
            <line x1={land.x} x2={land.x} y1={land.y} y2={BIG.h - BIG.pad} className="curve-guide" />
            <circle
              cx={land.x}
              cy={land.y}
              r={8}
              {...handleProps('land')}
              aria-label="Touches the row at"
              aria-valuemin={LIMITS.landTime[0] * 100}
              aria-valuemax={LIMITS.landTime[1] * 100}
              aria-valuenow={Math.round(params.landTime * 100)}
              aria-valuetext={`${pct(params.landTime)} of the landing time`}
            />
            <circle
              cx={peak.x}
              cy={peak.y}
              r={8}
              {...handleProps('peak')}
              aria-label="Bounce peak"
              aria-valuemin={0}
              aria-valuemax={LIMITS.overshoot[1] * 100}
              aria-valuenow={Math.round(params.overshoot * 100)}
              aria-valuetext={`bounce ${pct(params.overshoot)} at ${pct(params.peakTime)} of the landing time`}
            />
          </svg>

          <div className="curve-legend">
            <span className="legend-current">This curve</span>
            {comparePath && <span className="legend-compare">{compareLabel}</span>}
            <label className="inline-select">
              Compare with
              <select value={compareWith} onChange={(e) => setCompareWith(e.target.value as typeof compareWith)}>
                <option value="default">Default</option>
                {(Object.keys(KEY_LABEL) as CurveKey[])
                  .filter((k) => k !== curveKey)
                  .map((k) => (
                    <option key={k} value={k}>
                      {KEY_LABEL[k]}
                    </option>
                  ))}
                <option value="none">Nothing</option>
              </select>
            </label>
          </div>

          <CurvePreview path={path} comparePath={comparePath} compareLabel={compareLabel} durationSec={durationSec} slow={slow} />

          <div className="curve-actions">
            <label className="inline-check">
              <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} /> Preview at ¼ speed
            </label>
            <button type="button" className="chip-button" onClick={() => onChange({ ...defaults })}>
              Reset curve
            </button>
            <button type="button" className="chip-button" onClick={copy}>
              {copied ?? 'Copy CustomEase path'}
            </button>
          </div>
          <code className="path-out" title={path}>
            {path}
          </code>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ preview */

interface PreviewProps {
  readonly path: string;
  readonly comparePath: string | null;
  readonly compareLabel: string;
  readonly durationSec: number;
  readonly slow: boolean;
}

const LANE_H = 120;
const CELL = 34;
const TRAVEL = 70;
const PAUSE_SEC = 0.6;

/**
 * Two lanes play the landing with the real stop time: a cell falls onto the row line and
 * settles. The animation is a requestAnimationFrame loop owned by this component and cancelled
 * on unmount; it moves DOM nodes directly, so React does not re-render per frame.
 */
function CurvePreview({ path, comparePath, compareLabel, durationSec, slow }: PreviewProps) {
  const currentRef = useRef<HTMLDivElement>(null);
  const compareRef = useRef<HTMLDivElement>(null);
  // With reduced motion the preview waits for an explicit Play; after that it plays like for anyone.
  const [playing, setPlaying] = useState(() => !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false));
  const ease = useMemo(() => stopCurveEase('playground-preview-current', path), [path]);
  const compareEase = useMemo(() => (comparePath ? stopCurveEase('playground-preview-compare', comparePath) : null), [comparePath]);

  useEffect(() => {
    const place = (el: HTMLDivElement | null, fn: ((t: number) => number) | null, t: number) => {
      if (!el || !fn) return;
      el.style.transform = `translateY(${(fn(t) - 1) * TRAVEL}px)`;
    };
    if (!playing) {
      place(currentRef.current, ease, 1);
      place(compareRef.current, compareEase, 1);
      return;
    }
    const length = Math.max(0.05, durationSec) * (slow ? 4 : 1);
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const elapsed = ((now - start) / 1000) % (length + PAUSE_SEC);
      const t = Math.min(1, elapsed / length);
      place(currentRef.current, ease, t);
      place(compareRef.current, compareEase, t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [ease, compareEase, durationSec, slow, playing]);

  return (
    <div className="curve-preview">
      <div className="curve-lanes" style={{ height: LANE_H }}>
        <Lane cellRef={currentRef} label="This curve" variant="current" />
        {comparePath && <Lane cellRef={compareRef} label={compareLabel} variant="compare" />}
      </div>
      <div className="curve-preview-bar">
        <span className="field-help">
          Real landing time {durationSec.toFixed(2)} s{slow ? ', shown 4× slower' : ''}
        </span>
        <button type="button" className="chip-button" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
    </div>
  );
}

function Lane({ cellRef, label, variant }: { cellRef: React.RefObject<HTMLDivElement>; label: string; variant: 'current' | 'compare' }) {
  return (
    <div className={`curve-lane ${variant}`}>
      <div className="lane-row" style={{ top: LANE_H / 2 - CELL / 2, height: CELL }} />
      <div ref={cellRef} className="lane-cell" style={{ top: LANE_H / 2 - CELL / 2, width: CELL, height: CELL }} />
      <span className="lane-label">{label}</span>
    </div>
  );
}

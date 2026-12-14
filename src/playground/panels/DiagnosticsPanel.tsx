import type { Application } from 'pixi.js';
import type { EngineEvents } from '@engine/index';
import { useEngineSnapshot, useEventLog } from '../hooks';
import { Section, Stat, Toggle } from '../ui/controls';
import type { PanelProps } from './types';

const LIFECYCLE: ReadonlySet<keyof EngineEvents> = new Set<keyof EngineEvents>([
  'engine:built',
  'engine:reset',
  'set:active',
  'set:stopped',
  'spin:start',
  'spin:rejected',
  'spin:response',
  'spin:force',
  'spin:complete',
  'reel:landed',
  'icon:captured',
  'stretch:start',
  'stretch:end',
  'cell:fixed',
]);

const accept = (type: keyof EngineEvents) => LIFECYCLE.has(type);

function describe(type: keyof EngineEvents, payload: unknown): string {
  const p = payload as Record<string, unknown>;
  switch (type) {
    case 'spin:complete':
      return `#${p.spinId} in ${Math.round(p.durationMs as number)} ms`;
    case 'spin:response':
      return `#${p.spinId} after ${Math.round(p.afterMs as number)} ms`;
    case 'reel:landed':
      return `${p.reel} → [${(p.symbols as number[]).join(', ')}]`;
    case 'icon:captured':
      return `${p.reel} row ${p.row} @ ${(p.progress as number).toFixed(2)}`;
    default:
      return Object.entries(p)
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
        .join(' ');
  }
}

export function DiagnosticsPanel({ engine, app, config, update }: PanelProps & { app: Application | null }) {
  const { fps, diagnostics: d } = useEngineSnapshot(engine, app);
  const { events, clear } = useEventLog(engine, 80, accept);
  const dbg = config.debug;

  return (
    <>
      <Section title="Rendering">
        <Toggle
          label="Skip drawing hidden symbols at rest"
          hint="renderable = false for icons outside the window while a reel is idle"
          checked={dbg.cullOffscreen}
          onChange={(cullOffscreen) => update({ debug: { cullOffscreen } })}
        />
      </Section>

      <Section title="Runtime">
        <div className="stats">
          <Stat label="FPS" value={fps.toFixed(0)} warn={fps > 0 && fps < 50} />
          <Stat label="Engine tweens" value={d?.engineTweens ?? 0} />
          <Stat label="GSAP global" value={d?.gsapGlobalTweens ?? 0} />
          <Stat label="Display objects" value={d?.displayObjects ?? 0} />
          <Stat label="Culled icons" value={d?.culledIcons ?? 0} />
          <Stat label="Captured (upper layer)" value={d?.capturedIcons ?? 0} />
          <Stat label="Twin drift" value={`${d?.twinDriftPx ?? 0}px`} warn={(d?.twinDriftPx ?? 0) > 0.5} />
          <Stat label="CustomEase curves" value={d?.curves ?? 0} />
          <Stat label="Baked textures" value={d?.textures ?? 0} />
          <Stat label="Bus listeners" value={d?.listeners ?? 0} />
        </div>
        <p className="note">Twin drift is the largest |reel.y − twin.y| on any frame of the last stop (and now); frame-locked twins keep it at 0. At rest the engine owns 0 tweens.</p>
      </Section>

      <Section advanced title="Lifecycle events">
        <button type="button" className="chip-button" onClick={clear}>
          Clear
        </button>
        <ol className="event-log">
          {events.map((e) => (
            <li key={e.id}>
              <span className={`event-type t-${e.type.split(':')[0]}`}>{e.type}</span>
              <span className="event-body">{describe(e.type, e.payload)}</span>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

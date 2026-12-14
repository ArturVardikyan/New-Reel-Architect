import { useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Application } from 'pixi.js';
import type { DeepPartial, ReelEngine, ReelEngineConfig } from '@engine/index';
import { DiagnosticsPanel } from './panels/DiagnosticsPanel';
import { InspectorPanel } from './panels/InspectorPanel';
import { StressPanel } from './panels/StressPanel';
import { ErrorBoundary } from './ui/ErrorBoundary';

export type DrawerTab = 'flags' | 'flow' | 'performance' | 'stress';

const TABS: readonly { id: DrawerTab; label: string; hint: string }[] = [
  { id: 'flags', label: 'Store flags', hint: 'Live flags of every reel; reactions on them drive the engine' },
  { id: 'flow', label: 'Message flow', hint: 'Which layer talks to which, as it happens' },
  { id: 'performance', label: 'Performance', hint: 'FPS, live tweens, display objects, twin drift, events' },
  { id: 'stress', label: 'Stress test', hint: 'Spin, slam, reset and rebuild at random moments, then compare resources' },
];

interface DebugDrawerProps {
  readonly open: boolean;
  readonly tab: DrawerTab;
  readonly onTab: (tab: DrawerTab) => void;
  readonly onClose: () => void;
  readonly config: ReelEngineConfig;
  readonly update: (patch: DeepPartial<ReelEngineConfig>) => void;
  readonly engine: ReelEngine | null;
  readonly app: Application | null;
}

/**
 * Observation tools live apart from the settings (like DevTools' drawer): the stage stays visible
 * above, the settings stay usable on the right, and the numbers update while you change things.
 */
export function DebugDrawer({ open, tab, onTab, onClose, config, update, engine, app }: DebugDrawerProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  if (!open) return null;
  const props = { config, update, engine };

  const onKey = (e: ReactKeyboardEvent, i: number) => {
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length : -1;
    if (next < 0) return;
    e.preventDefault();
    onTab(TABS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <section className="drawer" aria-label="Debug tools">
      <div className="drawer-bar">
        <div className="drawer-tabs" role="tablist" aria-label="Debug tools">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              id={`drawer-tab-${t.id}`}
              type="button"
              role="tab"
              title={t.hint}
              aria-selected={tab === t.id}
              aria-controls="drawer-panel"
              tabIndex={tab === t.id ? 0 : -1}
              className={tab === t.id ? 'active' : ''}
              onClick={() => onTab(t.id)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="drawer-hint">{TABS.find((t) => t.id === tab)?.hint}</span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close debug tools" title="Close (`)">
          ✕
        </button>
      </div>
      <div className="drawer-body" role="tabpanel" id="drawer-panel" aria-labelledby={`drawer-tab-${tab}`} tabIndex={0}>
        <ErrorBoundary area="Debug tool" key={tab}>
          {tab === 'flags' && <InspectorPanel {...props} part="flags" />}
          {tab === 'flow' && <InspectorPanel {...props} part="flow" />}
          {tab === 'performance' && <DiagnosticsPanel {...props} app={app} />}
          {tab === 'stress' && <StressPanel {...props} />}
        </ErrorBoundary>
      </div>
    </section>
  );
}

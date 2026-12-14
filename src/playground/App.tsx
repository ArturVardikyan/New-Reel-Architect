import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Application } from 'pixi.js';
import { DEFAULT_CONFIG, geometryKey, mergeConfig, type DeepPartial, type HighlightTarget, type ReelEngine, type ReelEngineConfig } from '@engine/index';
import { clearConfig, loadConfig, saveConfig } from './configStorage';
import { clearConfigFromLink, configLink, readConfigFromLink } from './configShare';
import { DebugDrawer, type DrawerTab } from './DebugDrawer';
import { PixiStage } from './PixiStage';
import { DemoPanel } from './panels/DemoPanel';
import { SCENARIOS, type Scenario } from './scenarios';
import { SettingsPanel } from './settings/SettingsPanel';
import { CodeDialog } from './ui/CodeDialog';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { PanelContext } from './ui/panelContext';
import { WelcomeDialog } from './ui/WelcomeDialog';

type Mode = 'demo' | 'settings';
type Status = 'idle' | 'spinning' | 'waiting' | 'stopping';

/** Geometry changes rebuild the board; while a slider is dragged they are coalesced. */
const REBUILD_DEBOUNCE_MS = 140;
const WELCOME_KEY = 'reel-architecture-playground.welcome-seen';
/** Hover intent for the panel-to-stage outline. */
const HIGHLIGHT_ENTER_MS = 160;
const HIGHLIGHT_LEAVE_MS = 220;

const STATUS_TEXT: Record<Status, string> = {
  idle: 'Idle',
  spinning: 'Spinning',
  waiting: 'Waiting for the result',
  stopping: 'Landing',
};

function readWelcomeSeen(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
}

export function App() {
  // A shared link wins over the settings remembered in this browser.
  const [fromLink] = useState(() => readConfigFromLink());
  const [config, setConfig] = useState<ReelEngineConfig>(() => fromLink ?? loadConfig());
  const [codeOpen, setCodeOpen] = useState(false);
  const configRef = useRef(config);
  const [engine, setEngine] = useState<ReelEngine | null>(null);
  const [app, setApp] = useState<Application | null>(null);
  const [mode, setMode] = useState<Mode>('demo');
  const [query, setQuery] = useState('');
  const [selectedReel, setSelectedReel] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('flags');
  const [activeScenario, setActiveScenario] = useState<string | null>(null);
  const [hasSpun, setHasSpun] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !readWelcomeSeen());
  const [status, setStatus] = useState<Status>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const rebuildTimer = useRef<number | null>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);

  const flash = useCallback((text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice((current) => (current === text ? null : current)), 1800);
  }, []);

  /**
   * Single entry point for every control: the UI updates synchronously, the engine gets live
   * changes immediately and geometry changes after a short debounce (one rebuild per drag).
   */
  const update = useCallback(
    (patch: DeepPartial<ReelEngineConfig>) => {
      const next = mergeConfig(configRef.current, patch);
      configRef.current = next;
      setConfig(next);
      if (!engine) return;
      if (geometryKey(next.structure) !== geometryKey(engine.currentConfig.structure)) {
        if (rebuildTimer.current !== null) window.clearTimeout(rebuildTimer.current);
        rebuildTimer.current = window.setTimeout(() => {
          rebuildTimer.current = null;
          engine.configure(configRef.current);
        }, REBUILD_DEBOUNCE_MS);
      } else {
        engine.configure(patch);
      }
    },
    [engine],
  );

  const runScenario = useCallback(
    (scenario: Scenario) => {
      const next = mergeConfig(DEFAULT_CONFIG, scenario.patch);
      if (rebuildTimer.current !== null) window.clearTimeout(rebuildTimer.current);
      configRef.current = next;
      setConfig(next);
      setActiveScenario(scenario.id);
      if (!engine) return;
      engine.reset();
      engine.configure(next);
      window.setTimeout(() => engine.spin(), 80);
      if (scenario.manualResponse) flash('Press “Send result” when you are ready');
    },
    [engine, flash],
  );

  const resetAll = useCallback(() => {
    clearConfig();
    configRef.current = DEFAULT_CONFIG;
    setConfig(DEFAULT_CONFIG);
    engine?.configure(DEFAULT_CONFIG);
    setActiveScenario(null);
    setSelectedReel(null);
    flash('All settings are back to defaults');
  }, [engine, flash]);

  const copyLink = useCallback(() => {
    navigator.clipboard?.writeText(configLink(configRef.current)).then(
      () => flash('Link copied: it opens the playground with these settings'),
      () => flash('Clipboard is not available'),
    );
  }, [flash]);

  useEffect(() => {
    if (!fromLink) return;
    clearConfigFromLink();
    flash('Settings loaded from the link');
  }, [fromLink, flash]);

  const closeWelcome = useCallback(() => {
    setWelcomeOpen(false);
    try {
      window.localStorage.setItem(WELCOME_KEY, '1');
    } catch {
      // Without storage the welcome simply shows again next time.
    }
  }, []);

  const closeMenu = useCallback(() => {
    if (menuRef.current) menuRef.current.open = false;
  }, []);

  // Hover shows what a setting affects; when the pointer leaves, the picked reel stays outlined.
  // Both directions wait a moment, so sweeping the pointer across the panel does not flash the stage.
  const highlightTimer = useRef<number | null>(null);
  const highlight = useCallback(
    (target: HighlightTarget | null) => {
      if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
      highlightTimer.current = window.setTimeout(
        () => {
          highlightTimer.current = null;
          engine?.highlight(target ?? (selectedReel === null ? null : { kind: 'reel', index: selectedReel }));
        },
        target ? HIGHLIGHT_ENTER_MS : HIGHLIGHT_LEAVE_MS,
      );
    },
    [engine, selectedReel],
  );
  useEffect(
    () => () => {
      if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    },
    [],
  );
  const panelContext = useMemo(() => ({ query: query.trim().toLowerCase(), highlight }), [query, highlight]);

  // Persist settings (debounced) so a reload keeps the setup.
  useEffect(() => {
    const id = window.setTimeout(() => saveConfig(config), 300);
    return () => window.clearTimeout(id);
  }, [config]);

  useEffect(
    () => () => {
      if (rebuildTimer.current !== null) window.clearTimeout(rebuildTimer.current);
    },
    [],
  );

  // Engine → UI: status line, rejected spins, first spin, reels picked on the stage.
  useEffect(() => {
    if (!engine) return;
    const sync = () => {
      if (!engine.active.isRotating) setStatus('idle');
      else if (engine.awaitingResponse) setStatus('waiting');
      else setStatus(engine.inspect().some((u) => u.phase === 'stop') ? 'stopping' : 'spinning');
    };
    const offs = (['spin:start', 'spin:response', 'spin:complete', 'engine:reset', 'engine:built', 'set:active', 'reel:landed', 'config:applied'] as const).map((t) =>
      engine.events.on(t, sync),
    );
    offs.push(
      engine.events.on('spin:rejected', ({ reason }) => flash(`Spin rejected: ${reason}`)),
      engine.events.on('spin:start', () => setHasSpun(true)),
      engine.events.on('reel:selected', ({ index }) => {
        setSelectedReel(index);
        setMode('settings');
        setQuery('');
      }),
    );
    sync();
    return () => offs.forEach((off) => off());
  }, [engine, flash]);

  // The selected reel stays outlined on the stage.
  useEffect(() => {
    engine?.highlight(selectedReel === null ? null : { kind: 'reel', index: selectedReel });
  }, [engine, selectedReel, config.structure.main.reelCount]);

  const primary = useCallback(() => {
    if (!engine) return;
    if (engine.active.isRotating) engine.forceStop();
    else engine.spin();
  }, [engine]);

  // Keyboard: Space spins / force-stops, ` toggles the debug drawer, Escape closes the menu.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Key events can come from window or document (no closest()); treat those as "not typing".
      const target = event.target instanceof Element ? event.target : null;
      const typing = Boolean(target?.closest('input, select, textarea'));
      if (event.key === 'Escape' && menuRef.current?.open) {
        closeMenu();
        menuRef.current.querySelector('summary')?.focus();
        return;
      }
      if (typing) return;
      if (event.key === '`') {
        event.preventDefault();
        setDrawerOpen((open) => !open);
        return;
      }
      if (event.code === 'Space' && !target?.closest('button, [role="tab"], summary')) {
        event.preventDefault();
        primary();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (menuRef.current?.open && !menuRef.current.contains(e.target as Node)) closeMenu();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [primary, closeMenu]);

  const spinning = status !== 'idle';
  const settingsProps = { config, update, engine, selectedReel, selectReel: setSelectedReel };

  return (
    <div className={`layout${drawerOpen ? ' with-drawer' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <h1>Reel Architecture</h1>
          <span>A slot reel engine you can take apart</span>
        </div>
        <div className="actions">
          <button type="button" className="primary spin" disabled={!engine} onClick={primary} aria-keyshortcuts="Space">
            {spinning ? 'Force stop' : 'Spin'}
          </button>
          {config.response.manual && (
            // Kept in place for the whole manual mode so the header never shifts; active only while waiting.
            <button
              type="button"
              className={status === 'waiting' ? 'attention' : ''}
              disabled={status !== 'waiting'}
              title={status === 'waiting' ? 'Deliver the result to the reels' : 'Available while the reels wait for a result'}
              onClick={() => engine?.deliverResponse()}
            >
              Send result
            </button>
          )}
          <button type="button" disabled={!engine} onClick={() => engine?.reset()} title="Stop everything and show the current symbols at rest">
            Reset
          </button>
          <button type="button" className="icon-button" onClick={() => setWelcomeOpen(true)} aria-label="What is this? Open the introduction" title="What is this?">
            ?
          </button>
          <details className="menu" ref={menuRef}>
            <summary aria-label="More actions">⋯</summary>
            <div className="menu-body">
              <button type="button" onClick={() => { closeMenu(); engine?.rebuild(); }}>
                Rebuild the board
              </button>
              <button type="button" onClick={() => { closeMenu(); setCodeOpen(true); }}>
                Show code
              </button>
              <button type="button" onClick={() => { closeMenu(); copyLink(); }}>
                Copy link to this setup
              </button>
              <button type="button" onClick={() => { closeMenu(); resetAll(); }}>
                Reset all settings
              </button>
            </div>
          </details>
        </div>
      </header>

      <main className="workspace">
        <div className="stage-wrap">
          <ErrorBoundary area="Stage">
            <PixiStage
              initialConfig={config}
              onReady={(e, a) => {
                if (import.meta.env.DEV) window.__REEL_ENGINE__ = e;
                setEngine(e);
                setApp(a);
              }}
              onDispose={() => {
                setEngine(null);
                setApp(null);
              }}
            />
          </ErrorBoundary>
          {engine && !hasSpun && (
            <button type="button" className="stage-cta" onClick={primary}>
              ▶ Press <b>Spin</b> or <kbd>Space</kbd>
            </button>
          )}
          <div className="stage-footer">
            <span className={`status status-${status}`} role="status" aria-live="polite">
              <i aria-hidden /> {STATUS_TEXT[status]}
            </span>
            {app && (
              <span className="renderer-badge" title="Active renderer (falls back automatically)">
                {app.renderer.name.toUpperCase()}
              </span>
            )}
            <span className="stage-hint">Click a reel to tune it</span>
            <button type="button" className={`drawer-toggle${drawerOpen ? ' active' : ''}`} aria-expanded={drawerOpen} onClick={() => setDrawerOpen((o) => !o)} title="Debug tools (`)">
              Debug tools <kbd>`</kbd>
            </button>
          </div>
        </div>

        <aside className="panel" aria-label="Controls">
          <div className="panel-top">
            <div className="segmented mode-switch" role="group" aria-label="Panel mode">
              {(
                [
                  ['demo', 'Demo'],
                  ['settings', 'Settings'],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={mode === id} className={mode === id ? 'active' : ''} onClick={() => setMode(id)}>
                  {label}
                </button>
              ))}
            </div>
            <input
              className="search"
              type="search"
              placeholder="Search settings…"
              aria-label="Search settings"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (e.target.value) setMode('settings');
              }}
            />
          </div>
          <div className="panel-body" tabIndex={0}>
            <PanelContext.Provider value={panelContext}>
              <ErrorBoundary area="Panel" key={mode}>
                {mode === 'demo' ? (
                  <DemoPanel {...settingsProps} activeScenario={activeScenario} onRun={runScenario} onOpenSettings={() => setMode('settings')} />
                ) : (
                  <SettingsPanel {...settingsProps} />
                )}
              </ErrorBoundary>
            </PanelContext.Provider>
          </div>
          <div className="panel-footer">
            <button type="button" className="link-button" onClick={resetAll}>
              Reset all
            </button>
            <span className="panel-footer-actions">
              <button type="button" className="link-button" onClick={copyLink}>
                Copy link
              </button>
              <button type="button" className="link-button" onClick={() => setCodeOpen(true)}>
                Show code
              </button>
            </span>
          </div>
        </aside>
      </main>

      <DebugDrawer
        open={drawerOpen}
        tab={drawerTab}
        onTab={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        config={config}
        update={update}
        engine={engine}
        app={app}
      />

      <CodeDialog open={codeOpen} config={config} onClose={() => setCodeOpen(false)} onCopyLink={copyLink} />

      <WelcomeDialog
        open={welcomeOpen}
        onClose={closeWelcome}
        onTour={() => {
          closeWelcome();
          setMode('demo');
          runScenario(SCENARIOS[0]);
        }}
      />

      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}

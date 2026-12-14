import { useEffect, useRef, useState } from 'react';
import { Application } from 'pixi.js';
import { ReelEngine, type ReelEngineConfig } from '@engine/index';

type RendererPreference = 'webgl' | 'webgpu' | 'canvas';

interface PixiStageProps {
  readonly initialConfig: ReelEngineConfig;
  readonly onReady: (engine: ReelEngine, app: Application) => void;
  readonly onDispose: () => void;
}

interface Started {
  readonly app: Application;
  readonly engine: ReelEngine;
}

const RENDERERS: readonly RendererPreference[] = ['webgl', 'webgpu', 'canvas'];

function requestedRenderer(): RendererPreference | null {
  const value = new URLSearchParams(window.location.search).get('renderer');
  return value === 'webgl' || value === 'webgpu' || value === 'canvas' ? value : null;
}

/**
 * Exactly one Pixi Application lives on the page.
 *
 * Destroying an Application while another one is already rendering corrupts Pixi 8's shared
 * batching pools ("Cannot read properties of null (reading 'geometry')"), and the surviving
 * renderer stops drawing everything after the first broken batch. React StrictMode mounts effects
 * twice in development, so a second Application used to be created while the first was still
 * initialising. Now a remount reuses the in-flight instance, and destruction is deferred and
 * cancelled if the stage mounts again right away.
 */
let shared: { promise: Promise<Started>; host: HTMLElement; refs: number; destroyTimer: number | null } | null = null;

async function start(host: HTMLElement, config: ReelEngineConfig): Promise<Started> {
  const forced = requestedRenderer();
  const order = forced ? [forced] : RENDERERS;
  const errors: string[] = [];
  // Renderers are tried in order; the first one that can start AND build the board is kept.
  // Some machines report WebGL as supported but cannot create the context.
  for (const preference of order) {
    const app = new Application();
    try {
      await app.init({
        preference,
        resizeTo: host,
        background: '#080b13',
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
      });
      const engine = new ReelEngine({ renderer: app.renderer, parent: app.stage, config });
      return { app, engine };
    } catch (error) {
      errors.push(`${preference}: ${error instanceof Error ? error.message : String(error)}`);
      console.warn(`[PixiStage] ${preference} renderer failed, trying the next one`, error);
      try {
        app.destroy(true, { children: true });
      } catch {
        // A half-initialised application may not be destroyable; it is dropped either way.
      }
    }
  }
  throw new Error(errors.join(' · ') || 'no renderer available');
}

function acquire(host: HTMLElement, config: ReelEngineConfig): Promise<Started> {
  if (shared && shared.host === host) {
    shared.refs++;
    if (shared.destroyTimer !== null) {
      window.clearTimeout(shared.destroyTimer);
      shared.destroyTimer = null;
    }
    return shared.promise;
  }
  shared = { promise: start(host, config), host, refs: 1, destroyTimer: null };
  return shared.promise;
}

function release(): void {
  const current = shared;
  if (!current) return;
  current.refs--;
  if (current.refs > 0) return;
  current.destroyTimer = window.setTimeout(() => {
    if (shared !== current || current.refs > 0) return;
    shared = null;
    current.promise.then(
      ({ app, engine }) => {
        engine.destroy();
        app.destroy(true, { children: true });
      },
      () => undefined,
    );
  }, 0);
}

// A hot update of the stage would put a second renderer next to the first one: reload instead.
if (import.meta.hot) {
  import.meta.hot.dispose(() => window.location.reload());
}

/**
 * The only React component that touches Pixi. It owns the Application lifecycle and hands the
 * engine to the rest of the UI; everything else talks to the engine API.
 * `?renderer=webgl|webgpu|canvas` forces one renderer.
 */
export function PixiStage({ initialConfig, onReady, onDispose }: PixiStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const configRef = useRef(initialConfig);
  const [failure, setFailure] = useState<string | null>(null);
  const callbacks = useRef({ onReady, onDispose });
  callbacks.current = { onReady, onDispose };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let active = true;
    let observer: ResizeObserver | null = null;
    let ready = false;

    acquire(host, configRef.current).then(
      ({ app, engine }) => {
        if (!active) return;
        if (app.canvas.parentElement !== host) host.appendChild(app.canvas);
        const fit = (): void => engine.resize(host.clientWidth, host.clientHeight);
        observer = new ResizeObserver(() => {
          app.resize();
          fit();
        });
        observer.observe(host);
        fit();
        ready = true;
        callbacks.current.onReady(engine, app);
      },
      (error: unknown) => {
        if (!active) return;
        console.error('[PixiStage] no renderer could start', error);
        setFailure(error instanceof Error ? error.message : String(error));
      },
    );

    return () => {
      active = false;
      observer?.disconnect();
      if (ready) callbacks.current.onDispose();
      release();
    };
  }, []);

  return (
    <div className="stage" ref={hostRef} aria-label="Reels stage" role="region">
      {failure && (
        <div className="error-box stage-error" role="alert">
          <strong>The renderer could not start</strong>
          <span>WebGL, WebGPU and Canvas all failed. Check that hardware acceleration is enabled in the browser settings.</span>
          <code>{failure}</code>
        </div>
      )}
    </div>
  );
}

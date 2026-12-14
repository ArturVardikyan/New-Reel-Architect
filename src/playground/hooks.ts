import { useEffect, useRef, useState } from 'react';
import type { Application } from 'pixi.js';
import type { EngineDiagnostics, EngineEvents, ReelEngine } from '@engine/index';

export interface Snapshot {
  readonly fps: number;
  readonly diagnostics: EngineDiagnostics | null;
}

/** Polls engine diagnostics; React never subscribes to per-frame data. */
export function useEngineSnapshot(engine: ReelEngine | null, app: Application | null, intervalMs = 250): Snapshot {
  const [snapshot, setSnapshot] = useState<Snapshot>({ fps: 0, diagnostics: null });
  useEffect(() => {
    if (!engine || !app) return;
    const read = () => setSnapshot({ fps: app.ticker.FPS, diagnostics: engine.diagnostics() });
    read();
    const id = window.setInterval(read, intervalMs);
    return () => window.clearInterval(id);
  }, [engine, app, intervalMs]);
  return snapshot;
}

export interface LoggedEvent {
  readonly id: number;
  readonly time: number;
  readonly type: keyof EngineEvents;
  readonly payload: EngineEvents[keyof EngineEvents];
}

/**
 * Buffers engine events and flushes them to React at most every `flushMs`,
 * so a 7×6 grid emitting hundreds of events per spin never floods rendering.
 */
export function useEventLog(engine: ReelEngine | null, limit: number, accept: (type: keyof EngineEvents) => boolean, flushMs = 150) {
  const [events, setEvents] = useState<LoggedEvent[]>([]);
  const acceptRef = useRef(accept);
  acceptRef.current = accept;

  useEffect(() => {
    if (!engine) return;
    let buffer: LoggedEvent[] = [];
    let counter = 0;
    const off = engine.events.onAny((type, payload) => {
      if (!acceptRef.current(type)) return;
      buffer.push({ id: ++counter, time: performance.now(), type, payload });
    });
    const id = window.setInterval(() => {
      if (buffer.length === 0) return;
      const chunk = buffer;
      buffer = [];
      setEvents((prev) => [...chunk.reverse(), ...prev].slice(0, limit));
    }, flushMs);
    return () => {
      off();
      window.clearInterval(id);
    };
  }, [engine, limit, flushMs]);

  return { events, clear: () => setEvents([]) };
}

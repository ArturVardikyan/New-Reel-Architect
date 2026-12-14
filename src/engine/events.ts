import type { ActiveSet, SpeedType, SymbolId } from './config/types';
import type { ReelPhase } from './reel/ReelStore';

/** Layer that produced a trace message; drives the architecture inspector. */
export type MvcLayer =
  | 'Engine'
  | 'ActiveReelsStore'
  | 'ReelsController'
  | 'SmallReelsController'
  | 'ReelController'
  | 'ReelStore'
  | 'ReelView'
  | 'UpperLayer';

export interface TraceMessage {
  readonly from: MvcLayer;
  readonly to: MvcLayer;
  readonly action: string;
  readonly reel?: string;
}

export interface EngineEvents {
  'engine:built': { units: number; boards: number };
  'engine:reset': { reason: string };
  'engine:destroyed': Record<string, never>;
  'set:active': { set: ActiveSet };
  'set:stopped': { set: string };
  'spin:start': { spinId: number; speed: SpeedType; sets: string[] };
  'spin:rejected': { reason: string };
  'spin:response': { spinId: number; afterMs: number };
  'spin:force': { spinId: number };
  'spin:complete': { spinId: number; grids: Record<string, SymbolId[][]>; durationMs: number };
  'reel:phase': { reel: string; from: ReelPhase; to: ReelPhase };
  'reel:repeat': { reel: string };
  'reel:landed': { reel: string; symbols: SymbolId[] };
  'reel:culled': { reel: string; culled: number };
  'icon:captured': { reel: string; row: number; symbol: SymbolId; progress: number };
  'stretch:start': { reel: string };
  'stretch:end': { reel: string };
  'cell:fixed': { reel: string; fixed: boolean };
  'config:applied': { mode: 'live' | 'rebuild' };
  /** A main-board reel was clicked on the canvas (the panel selects it for per-reel editing). */
  'reel:selected': { index: number };
  trace: TraceMessage;
}

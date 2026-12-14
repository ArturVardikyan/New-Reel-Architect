import { DEFAULT_CONFIG, type DeepPartial, type ReelEngine, type ReelEngineConfig, type ReelParams } from '@engine/index';

export interface SettingsProps {
  readonly config: ReelEngineConfig;
  readonly update: (patch: DeepPartial<ReelEngineConfig>) => void;
  readonly engine: ReelEngine | null;
  /** Main reel picked on the canvas (or in the per-reel table) for per-reel editing. */
  readonly selectedReel: number | null;
  readonly selectReel: (index: number | null) => void;
}

export const D = DEFAULT_CONFIG;

export const differs = (a: unknown, b: unknown): boolean => JSON.stringify(a) !== JSON.stringify(b);

/** Applies a patch to every reel's params (the "all reels" controls). */
export function patchAllReels(config: ReelEngineConfig, patch: Partial<ReelParams>): DeepPartial<ReelEngineConfig> {
  return { structure: { main: { reels: config.structure.main.reels.map((r) => ({ ...r, ...patch })) } } };
}

export function patchReel(config: ReelEngineConfig, index: number, patch: Partial<ReelParams>): DeepPartial<ReelEngineConfig> {
  return { structure: { main: { reels: config.structure.main.reels.map((r, i) => (i === index ? { ...r, ...patch } : r)) } } };
}

/** True when every active reel has the same value for the key; otherwise the "all reels" field is mixed. */
export function uniformValue<K extends keyof ReelParams>(config: ReelEngineConfig, key: K): boolean {
  const reels = config.structure.main.reels.slice(0, config.structure.main.reelCount);
  return reels.every((r) => JSON.stringify(r[key]) === JSON.stringify(reels[0][key]));
}

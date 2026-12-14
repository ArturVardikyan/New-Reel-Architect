import { DEFAULT_CONFIG, mergeConfig, type DeepPartial, type ReelEngineConfig } from '@engine/index';

const KEY = 'reel-architecture-playground.config';
const VERSION = 3;

/** Restores the last session's settings; any storage or parse problem falls back to defaults. */
export function loadConfig(): ReelEngineConfig {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as { version?: number; config?: DeepPartial<ReelEngineConfig> };
    if (parsed.version !== VERSION || !parsed.config) return DEFAULT_CONFIG;
    return mergeConfig(DEFAULT_CONFIG, parsed.config);
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(config: ReelEngineConfig): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ version: VERSION, config }));
  } catch {
    // Storage can be unavailable (private mode, quota); settings simply are not remembered.
  }
}

export function clearConfig(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

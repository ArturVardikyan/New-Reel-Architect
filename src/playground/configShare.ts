import { DEFAULT_CONFIG, mergeConfig, type DeepPartial, type ReelEngineConfig } from '@engine/index';

const HASH_KEY = 'config=';

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Only the values that differ from `base`. Arrays are compared whole and kept whole, because
 * mergeConfig replaces arrays instead of merging them.
 */
export function configDiff(value: unknown, base: unknown): unknown {
  if (isPlainObject(value) && isPlainObject(base)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      const d = configDiff(value[key], base[key]);
      if (d !== undefined) out[key] = d;
    }
    return Object.keys(out).length ? out : undefined;
  }
  if (Array.isArray(value) || Array.isArray(base)) return JSON.stringify(value) === JSON.stringify(base) ? undefined : value;
  return Object.is(value, base) ? undefined : value;
}

export function changedSettings(config: ReelEngineConfig): DeepPartial<ReelEngineConfig> {
  return (configDiff(config, DEFAULT_CONFIG) ?? {}) as DeepPartial<ReelEngineConfig>;
}

/* base64url of UTF-8 JSON: safe in a URL fragment, never sent to a server (fragments stay local). */

function encode(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(text: string): string {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** A link that opens the playground with the current settings. */
export function configLink(config: ReelEngineConfig): string {
  const url = new URL(window.location.href);
  const diff = changedSettings(config);
  url.hash = Object.keys(diff).length ? HASH_KEY + encode(JSON.stringify(diff)) : '';
  return url.toString();
}

/**
 * Settings carried by the page link, merged over the defaults; null when the link has none or
 * they cannot be read. Values go through the same merge as every other config change.
 */
export function readConfigFromLink(): ReelEngineConfig | null {
  try {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash.startsWith(HASH_KEY)) return null;
    const parsed: unknown = JSON.parse(decode(hash.slice(HASH_KEY.length)));
    if (!isPlainObject(parsed)) return null;
    return mergeConfig(DEFAULT_CONFIG, parsed as DeepPartial<ReelEngineConfig>);
  } catch {
    return null;
  }
}

/** Removes the settings from the address bar once they are applied, so a reload keeps later edits. */
export function clearConfigFromLink(): void {
  if (!window.location.hash.replace(/^#/, '').startsWith(HASH_KEY)) return;
  const url = new URL(window.location.href);
  url.hash = '';
  window.history.replaceState(null, '', url.toString());
}

/** TypeScript that recreates the current setup with the engine API. */
export function setupCode(config: ReelEngineConfig): string {
  const diff = changedSettings(config);
  const body = Object.keys(diff).length
    ? JSON.stringify(diff, null, 2)
        .replace(/"([A-Za-z_$][\w$]*)":/g, '$1:')
        .split('\n')
        .map((line, i) => (i === 0 ? line : `  ${line}`))
        .join('\n')
    : '{}';
  return [
    "import { Application } from 'pixi.js';",
    "import { ReelEngine } from './engine';",
    '',
    'const app = new Application();',
    'await app.init({ resizeTo: window });',
    'document.body.appendChild(app.canvas);',
    '',
    '// Only the values that differ from DEFAULT_CONFIG; everything else keeps its default.',
    'const engine = new ReelEngine({',
    '  renderer: app.renderer,',
    '  parent: app.stage,',
    `  config: ${body},`,
    '});',
    'engine.resize(app.screen.width, app.screen.height);',
    '',
    'engine.spin();',
  ].join('\n');
}

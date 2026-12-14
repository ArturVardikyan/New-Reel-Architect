import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, mergeConfig } from '@engine/index';
import { changedSettings, clearConfigFromLink, configDiff, configLink, readConfigFromLink, setupCode } from '../configShare';

describe('configDiff', () => {
  it('keeps only changed leaves; arrays are compared and kept whole', () => {
    expect(configDiff({ a: 1, b: { c: 2, d: 3 } }, { a: 1, b: { c: 2, d: 4 } })).toEqual({ b: { d: 3 } });
    expect(configDiff({ list: [1, 2] }, { list: [1, 2] })).toBeUndefined();
    expect(configDiff({ list: [1, 3] }, { list: [1, 2] })).toEqual({ list: [1, 3] });
  });

  it('the defaults have no changes', () => {
    expect(changedSettings(DEFAULT_CONFIG)).toEqual({});
  });
});

describe('share link', () => {
  const custom = mergeConfig(DEFAULT_CONFIG, { timing: { timeScale: 0.5 }, stretch: { enabled: false }, response: { manual: true } });

  it('round-trips through the address fragment, carrying only the changes', () => {
    const link = new URL(configLink(custom));
    expect(link.hash.startsWith('#config=')).toBe(true);
    // Fragments never reach a server; base64url keeps the link clean.
    expect(link.hash.slice('#config='.length)).toMatch(/^[A-Za-z0-9_-]+$/);
    window.location.hash = link.hash;
    expect(readConfigFromLink()).toEqual(custom);
  });

  it('a default setup produces a plain link', () => {
    expect(new URL(configLink(DEFAULT_CONFIG)).hash).toBe('');
  });

  it('ignores a broken or foreign fragment', () => {
    window.location.hash = '#config=@@not-base64@@';
    expect(readConfigFromLink()).toBeNull();
    window.location.hash = '#section-motion';
    expect(readConfigFromLink()).toBeNull();
  });

  it('clears the settings from the address bar once applied, and leaves other fragments alone', () => {
    window.location.hash = new URL(configLink(custom)).hash;
    clearConfigFromLink();
    expect(window.location.hash).toBe('');
    window.location.hash = '#section-motion';
    clearConfigFromLink();
    expect(window.location.hash).toBe('#section-motion');
  });
});

describe('setupCode', () => {
  it('passes only the changed values to the engine', () => {
    const code = setupCode(mergeConfig(DEFAULT_CONFIG, { timing: { timeScale: 0.35 } }));
    expect(code).toContain('new ReelEngine({');
    expect(code).toContain('timeScale: 0.35');
    expect(code).not.toContain('speedDuration');
  });

  it('with defaults, the config is empty', () => {
    expect(setupCode(DEFAULT_CONFIG)).toContain('config: {},');
  });
});

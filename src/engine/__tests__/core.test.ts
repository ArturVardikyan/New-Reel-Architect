import { describe, expect, it } from 'vitest';
import { EventBus } from '../core/EventBus';
import { SeededRandom } from '../core/SeededRandom';
import { mergeConfig } from '../config/mergeConfig';
import { DEFAULT_CONFIG, SYMBOL_LIBRARY } from '../config/defaults';
import { applyModeOf, geometryKey, reelTimingKey } from '../config/classify';
import { SeededResultProvider } from '../result/ResultProvider';

describe('SeededRandom', () => {
  it('produces the same sequence for the same seed', () => {
    const a = new SeededRandom(42);
    const b = new SeededRandom(42);
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(Array.from({ length: 20 }, () => b.next()));
  });

  it('stays in [0, 1) and differs between seeds', () => {
    const a = new SeededRandom(1);
    const b = new SeededRandom(2);
    const values = Array.from({ length: 500 }, () => a.next());
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(values[0]).not.toBe(b.next());
  });

  it('respects weights', () => {
    const rng = new SeededRandom(7);
    const items = [
      { id: 'rare', w: 1 },
      { id: 'common', w: 99 },
    ];
    let common = 0;
    for (let i = 0; i < 2000; i++) if (rng.pickWeighted(items, (x) => x.w).id === 'common') common++;
    expect(common / 2000).toBeGreaterThan(0.95);
  });
});

describe('SeededResultProvider', () => {
  const symbols = SYMBOL_LIBRARY.slice(0, 8);

  it('fillers never shift the result stream', () => {
    const a = new SeededResultProvider(symbols, { seed: 9, specialBoost: 1 });
    const b = new SeededResultProvider(symbols, { seed: 9, specialBoost: 1 });
    for (let i = 0; i < 50; i++) b.nextFiller();
    expect([a.nextColumn(3), a.nextColumn(4)]).toEqual([b.nextColumn(3), b.nextColumn(4)]);
  });

  it('specialBoost makes the special symbol more frequent', () => {
    const count = (boost: number) => {
      const p = new SeededResultProvider(symbols, { seed: 3, specialBoost: boost });
      let n = 0;
      for (let i = 0; i < 400; i++) n += p.nextColumn(3).filter((id) => id === 6).length;
      return n;
    };
    expect(count(6)).toBeGreaterThan(count(1) * 2);
  });
});

describe('EventBus', () => {
  it('delivers typed events, supports onAny and counts listeners', () => {
    const bus = new EventBus<{ a: number; b: string }>();
    const seen: unknown[] = [];
    const offA = bus.on('a', (v) => seen.push(v));
    const offAny = bus.onAny((type, payload) => seen.push(`${String(type)}:${String(payload)}`));
    bus.emit('a', 1);
    bus.emit('b', 'x');
    expect(seen).toEqual([1, 'a:1', 'b:x']);
    expect(bus.listenerCount).toBe(2);
    offA();
    offAny();
    expect(bus.listenerCount).toBe(0);
  });

  it('a listener removing itself during emit does not break delivery', () => {
    const bus = new EventBus<{ a: number }>();
    const calls: string[] = [];
    const off = bus.on('a', () => {
      calls.push('first');
      off();
    });
    bus.on('a', () => calls.push('second'));
    bus.emit('a', 1);
    bus.emit('a', 2);
    expect(calls).toEqual(['first', 'second', 'second']);
  });
});

describe('config', () => {
  it('mergeConfig is immutable, deep, and replaces arrays as a whole', () => {
    const next = mergeConfig(DEFAULT_CONFIG, { timing: { intro: { duration: 0.3 } }, upperLayer: { layerChangingSymbols: [1] } });
    expect(next.timing.intro.duration).toBe(0.3);
    expect(next.timing.intro.enabled).toBe(DEFAULT_CONFIG.timing.intro.enabled);
    expect(next.upperLayer.layerChangingSymbols).toEqual([1]);
    expect(DEFAULT_CONFIG.timing.intro.duration).not.toBe(0.3);
  });

  it('only geometry changes require a rebuild', () => {
    const reels = DEFAULT_CONFIG.structure.main.reels;
    const timingOnly = mergeConfig(DEFAULT_CONFIG, {
      structure: { main: { reels: reels.map((r) => ({ ...r, speedDuration: 0.9, layerThresholds: [0.1] })) } },
      timing: { speedType: 'turbo' },
      response: { seed: 1 },
    });
    expect(applyModeOf(DEFAULT_CONFIG, timingOnly)).toBe('live');
    expect(reelTimingKey(timingOnly.structure)).not.toBe(reelTimingKey(DEFAULT_CONFIG.structure));

    const geometry = mergeConfig(DEFAULT_CONFIG, { structure: { main: { reels: reels.map((r) => ({ ...r, blocks: 4 })) } } });
    expect(applyModeOf(DEFAULT_CONFIG, geometry)).toBe('rebuild');
  });

  it('reels beyond reelCount do not affect geometry', () => {
    const reels = [...DEFAULT_CONFIG.structure.main.reels];
    reels[6] = { ...reels[6], visibleRows: 6 };
    const next = mergeConfig(DEFAULT_CONFIG, { structure: { main: { reels } } });
    expect(geometryKey(next.structure)).toBe(geometryKey(DEFAULT_CONFIG.structure));
  });
});

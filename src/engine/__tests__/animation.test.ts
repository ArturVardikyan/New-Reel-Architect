import { describe, expect, it } from 'vitest';
import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { buildAnimationParamsCache, stripGeometry } from '../animation/AnimationParamsCache';
import { StopCurveRegistry, buildStopCurvePath } from '../animation/StopCurve';
import { DEFAULT_CONFIG, DEFAULT_REEL, iconsInReel } from '../config/defaults';
import type { StopCurveParams } from '../config/types';

gsap.registerPlugin(CustomEase);

const sample = (path: string, steps = 400): number[] => {
  const ease = CustomEase.create(`t${Math.random()}`, path);
  return Array.from({ length: steps + 1 }, (_, i) => ease(i / steps));
};

describe('stop curve generator', () => {
  const params: StopCurveParams = { landTime: 0.42, overshoot: 0.1, peakTime: 0.62, entrySlope: 2.2 };

  it('starts at 0, ends at 1 and overshoots by the requested amount', () => {
    const values = sample(buildStopCurvePath(params));
    expect(values[0]).toBeCloseTo(0, 3);
    expect(values[values.length - 1]).toBeCloseTo(1, 3);
    expect(Math.max(...values)).toBeCloseTo(1 + params.overshoot, 2);
  });

  it('first reaches the target around landTime', () => {
    const values = sample(buildStopCurvePath(params));
    const firstAtTarget = values.findIndex((v) => v >= 1) / (values.length - 1);
    expect(firstAtTarget).toBeGreaterThan(params.landTime - 0.05);
    expect(firstAtTarget).toBeLessThan(params.landTime + 0.05);
  });

  it('without overshoot never passes the target', () => {
    const values = sample(buildStopCurvePath({ ...params, overshoot: 0 }));
    expect(Math.max(...values)).toBeLessThanOrEqual(1.0001);
  });

  it('overshoot scale shrinks the peak (overshoot decay by reel index)', () => {
    const full = Math.max(...sample(buildStopCurvePath(params, 1)));
    const half = Math.max(...sample(buildStopCurvePath(params, 0.5)));
    expect(half - 1).toBeCloseTo((full - 1) / 2, 2);
  });

  it('registry only re-registers changed curves', () => {
    const registry = new StopCurveRegistry();
    registry.register('a', params);
    registry.register('a', params);
    registry.register('b', { ...params, overshoot: 0.05 });
    expect(registry.size).toBe(2);
    expect(registry.path('a')).toBe(buildStopCurvePath(params));
  });
});

describe('animation params cache (block-strip geometry)', () => {
  const t = DEFAULT_CONFIG.timing;
  const build = (reel = DEFAULT_REEL, index = 0, count = 5) =>
    buildAnimationParamsCache({
      reel,
      reelIndex: index,
      reelCount: count,
      kind: 'main',
      factors: t.speedFactors,
      curves: t.curves,
      intro: t.intro,
      registry: new StopCurveRegistry(),
    });

  it('iconsInReel is always a whole number of blocks', () => {
    for (const blocks of [3, 4, 5, 6]) for (const visibleRows of [1, 3, 4]) {
      expect(iconsInReel({ ...DEFAULT_REEL, blocks, visibleRows }) % visibleRows).toBe(0);
    }
  });

  it('loop scrolls (blocks − 1) blocks and stop scrolls (blocks − 2) blocks', () => {
    for (const blocks of [3, 4, 5]) {
      const reel = { ...DEFAULT_REEL, blocks };
      const g = stripGeometry(reel);
      const c = build(reel).standard;
      expect(c.loop.posEnd - c.loop.posStart).toBeCloseTo((blocks - 1) * g.blockHeight);
      expect(c.stop.posEndStop - c.stop.posStart).toBeCloseTo((blocks - 2) * g.blockHeight);
      expect(c.stop.posEndStop).toBe(g.startY);
    }
  });

  it('derives durations from speedDuration and the speed factors', () => {
    const c = build();
    for (const speed of ['standard', 'fast', 'turbo'] as const) {
      expect(c[speed].loop.duration).toBeCloseTo(DEFAULT_REEL.speedDuration / t.speedFactors[speed].loopDivisor);
      expect(c[speed].stop.duration).toBeCloseTo(DEFAULT_REEL.speedDuration * t.speedFactors[speed].stopFactor);
    }
    expect(c.turbo.intro.duration).toBe(0);
    expect(c.standard.intro.duration).toBe(t.intro.duration);
  });

  it('every stop uses its own registered ease and exposes its landing moment', () => {
    const c = build(DEFAULT_REEL, 2);
    expect(c.standard.stop.ease).toBe('stop.main.2.standard.standard');
    expect(c.standard.stopTurbo.ease).toContain('.turbo.');
    expect(c.standard.stopStretch.ease).toContain('.stretch.');
    expect(c.standard.stop.landAt).toBeCloseTo(t.curves.byKey.standard.landTime);
  });
});

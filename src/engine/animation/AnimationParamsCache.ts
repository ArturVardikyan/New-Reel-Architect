import type { CurveKey, CurvesConfig, IntroConfig, ReelParams, SpeedFactors, SpeedType, StopCurveParams } from '../config/types';
import type { StopCurveRegistry } from './StopCurve';

export interface IntroParams {
  readonly posEndIntro: number;
  readonly duration: number;
}

export interface LoopParams {
  readonly posStart: number;
  readonly posEnd: number;
  readonly duration: number;
}

export interface StopParams {
  readonly posStart: number;
  readonly posEndStop: number;
  readonly duration: number;
  readonly ease: string;
  /** Stop progress at which the curve first reaches the target (landing moment). */
  readonly landAt: number;
}

export interface ReelAnimationParams {
  readonly intro: IntroParams;
  readonly loop: LoopParams;
  readonly stop: StopParams;
  /** Used for turbo and for force stop. */
  readonly stopTurbo: StopParams;
  /** Used after a stretch (anticipation) loop sequence. */
  readonly stopStretch: StopParams;
}

export type AnimationParamsCache = Readonly<Record<SpeedType, ReelAnimationParams>>;

export const SPEED_TYPES: readonly SpeedType[] = ['standard', 'fast', 'turbo'];

/**
 * Strip geometry of one reel in its own window coordinates (window top = 0).
 * Icon i sits at local y = i × iconHeight inside the moving strip.
 */
export interface StripGeometry {
  /** Strip y at which block 1 (the visible block) fills the window. */
  readonly startY: number;
  /** Height of one block = visibleRows × iconHeight. */
  readonly blockHeight: number;
  readonly blocks: number;
}

export const stripGeometry = (p: ReelParams): StripGeometry => ({
  startY: -p.visibleRows * p.iconHeight,
  blockHeight: p.visibleRows * p.iconHeight,
  blocks: p.blocks,
});

export interface CacheInput {
  readonly reel: ReelParams;
  readonly reelIndex: number;
  readonly reelCount: number;
  /** `main` reels use the speed curves; small reels use the `small` curve. */
  readonly kind: 'main' | 'small';
  readonly factors: Readonly<Record<SpeedType, SpeedFactors>>;
  readonly curves: CurvesConfig;
  readonly intro: IntroConfig;
  readonly registry: StopCurveRegistry;
}

/**
 * Pre-computes every tween parameter of one reel for every speed type, so the controller only
 * looks values up (`cache[speed].stop`) and never does geometry or easing math during a spin.
 *
 *  loop:  posStart shows the last block, posEnd shows block 0; one repeat scrolls (blocks − 1) blocks.
 *  stop:  posStart → startY (the visible block); one tween scrolls (blocks − 2) blocks.
 */
export function buildAnimationParamsCache(input: CacheInput): AnimationParamsCache {
  const { reel, factors, curves, intro, registry } = input;
  const g = stripGeometry(reel);
  const posStart = g.startY - (g.blocks - 2) * g.blockHeight;
  const posEnd = g.startY + g.blockHeight;
  const loopDistance = posEnd - posStart;
  const stopDistance = g.startY - posStart;
  const decay = input.reelCount > 1 ? (curves.overshootDecayByReel * input.reelIndex) / (input.reelCount - 1) : 0;
  const overshootScale = Math.max(0, 1 - decay);

  const curve = (key: CurveKey, speed: SpeedType, stopDuration: number, loopDuration: number): string => {
    const base: StopCurveParams = curves.byKey[key];
    // Start velocity of the stop = entrySlope × stopDistance / stopDuration; matching it to the
    // loop velocity (loopDistance / loopDuration) removes the speed jump at the hand-over.
    const entrySlope = curves.matchLoopSpeed ? (loopDistance / loopDuration) * (stopDuration / stopDistance) : base.entrySlope;
    const name = `stop.${input.kind}.${input.reelIndex}.${key}.${speed}`;
    return registry.register(name, { ...base, entrySlope }, overshootScale);
  };

  // Without overshoot the curve only approaches the target, so the landing is near the end.
  const landAt = (key: CurveKey): number => {
    const c = curves.byKey[key];
    return c.overshoot * overshootScale < 0.001 ? 0.9 : Math.min(0.85, Math.max(0.15, c.landTime));
  };

  const build = (speed: SpeedType): ReelAnimationParams => {
    const fac = factors[speed];
    const turboFac = factors.turbo;
    const loopDuration = reel.speedDuration / fac.loopDivisor;
    const stopDuration = reel.speedDuration * fac.stopFactor;
    const turboLoop = reel.speedDuration / turboFac.loopDivisor;
    const turboStop = reel.speedDuration * turboFac.stopFactor;
    const stretchStop = stopDuration * 1.6;
    const mainKey: CurveKey = input.kind === 'small' ? 'small' : speed;
    const turboKey: CurveKey = input.kind === 'small' ? 'small' : 'turbo';
    return {
      intro: {
        posEndIntro: g.startY - intro.distance * reel.iconHeight,
        duration: speed === 'turbo' || !intro.enabled ? 0 : intro.duration,
      },
      loop: { posStart, posEnd, duration: loopDuration },
      stop: { posStart, posEndStop: g.startY, duration: stopDuration, ease: curve(mainKey, speed, stopDuration, loopDuration), landAt: landAt(mainKey) },
      stopTurbo: { posStart, posEndStop: g.startY, duration: turboStop, ease: curve(turboKey, 'turbo', turboStop, turboLoop), landAt: landAt(turboKey) },
      stopStretch: { posStart, posEndStop: g.startY, duration: stretchStop, ease: curve('stretch', speed, stretchStop, loopDuration), landAt: landAt('stretch') },
    };
  };

  return { standard: build('standard'), fast: build('fast'), turbo: build('turbo') };
}

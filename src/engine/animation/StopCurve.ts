import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import type { StopCurveParams } from '../config/types';

gsap.registerPlugin(CustomEase);

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const f = (v: number): string => v.toFixed(4).replace(/\.?0+$/, '') || '0';

/**
 * Builds the SVG path of a stop curve: one ease that carries the deceleration, the landing,
 * the overshoot and the settle, so a reel stop is a single tween.
 *
 *   value
 *   1+o ┤            ╭──╮            o  = overshoot
 *     1 ┤      ╭────╯    ╰─────────   L  = landTime  (first time at target)
 *       │   ╭─╯                      P  = peakTime  (top of the overshoot)
 *     0 ┼──╯                         s  = entrySlope (start velocity / average velocity)
 *       0      L    P               1
 */
export function buildStopCurvePath(params: StopCurveParams, overshootScale = 1): string {
  const overshoot = Math.max(0, params.overshoot * overshootScale);
  const slope = Math.max(0.1, params.entrySlope);

  if (overshoot < 0.001) {
    const x1 = 0.25;
    return `M0,0 C${f(x1)},${f(Math.min(0.95, x1 * slope))} 0.6,1 1,1`;
  }

  const land = clamp(params.landTime, 0.15, 0.85);
  const peak = clamp(Math.max(params.peakTime, land + 0.06), land + 0.06, 0.95);
  // Slope when crossing the target, chosen so the curve reaches the peak smoothly.
  const crossSlope = (overshoot * 2.2) / (peak - land);

  const x1 = land * 0.3;
  const y1 = Math.min(0.9, x1 * slope);
  const x2 = land * 0.8;
  const y2 = clamp(1 - crossSlope * (land - x2), y1, 0.999);

  const dx = (peak - land) * 0.4;
  const c3x = land + dx;
  const c3y = Math.min(1 + overshoot, 1 + crossSlope * dx);
  const c4x = peak - (peak - land) * 0.3;

  const c5x = peak + (1 - peak) * 0.35;
  const c6x = 1 - (1 - peak) * 0.4;

  return [
    'M0,0',
    `C${f(x1)},${f(y1)} ${f(x2)},${f(y2)} ${f(land)},1`,
    `C${f(c3x)},${f(c3y)} ${f(c4x)},${f(1 + overshoot)} ${f(peak)},${f(1 + overshoot)}`,
    `C${f(c5x)},${f(1 + overshoot)} ${f(c6x)},1 1,1`,
  ].join(' ');
}

/**
 * Returns the ease function of a curve path, for previews and charts outside the engine. The
 * name is a separate CustomEase slot: tools use their own names so they never replace a curve
 * the reels are using.
 */
export function stopCurveEase(name: string, path: string): (progress: number) => number {
  return CustomEase.create(name, path) as (progress: number) => number;
}

/**
 * Registers stop curves as named GSAP CustomEases. Re-registering a name replaces the curve,
 * so changing a slider updates every future stop that uses that name.
 */
export class StopCurveRegistry {
  private readonly paths = new Map<string, string>();

  register(name: string, params: StopCurveParams, overshootScale = 1): string {
    const path = buildStopCurvePath(params, overshootScale);
    if (this.paths.get(name) !== path) {
      CustomEase.create(name, path);
      this.paths.set(name, path);
    }
    return name;
  }

  path(name: string): string | undefined {
    return this.paths.get(name);
  }

  get size(): number {
    return this.paths.size;
  }
}

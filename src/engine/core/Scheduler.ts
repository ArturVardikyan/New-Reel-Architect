import { gsap } from 'gsap';

type Animation = gsap.core.Tween | gsap.core.Timeline;

/** Per-frame callback registered on the GSAP ticker; `kill()` unregisters it. */
export interface TickerHandle {
  kill(): void;
}

/**
 * Owns every GSAP animation, delayed call and ticker callback created by one component.
 *
 * Components never call `gsap.to` / `gsap.delayedCall` / `gsap.ticker.add` directly: they go
 * through a scheduler, so cancelling a component is a single `killAll()` and the number of live
 * animations can be measured at any time (`activeCount`).
 */
export class Scheduler {
  private readonly animations = new Set<Animation>();
  private readonly tickers = new Set<TickerHandle>();
  private timeScale = 1;

  constructor(private readonly label: string) {}

  /** Calls `update(dtSeconds)` every frame, scaled by this scheduler's time scale. */
  ticker(update: (dtSeconds: number) => void): TickerHandle {
    const callback = (_time: number, deltaMs: number): void => update((deltaMs / 1000) * this.timeScale);
    gsap.ticker.add(callback);
    const handle: TickerHandle = {
      kill: () => {
        gsap.ticker.remove(callback);
        this.tickers.delete(handle);
      },
    };
    this.tickers.add(handle);
    return handle;
  }

  tween(target: object, vars: gsap.TweenVars): gsap.core.Tween {
    const userComplete = vars.onComplete;
    const tween = gsap.to(target, {
      ...vars,
      onComplete: () => {
        this.animations.delete(tween);
        userComplete?.call(tween);
      },
    });
    tween.timeScale(this.timeScale);
    tween.data = this.label;
    this.animations.add(tween);
    return tween;
  }

  fromTo(target: object, from: gsap.TweenVars, vars: gsap.TweenVars): gsap.core.Tween {
    const userComplete = vars.onComplete;
    const tween = gsap.fromTo(target, from, {
      ...vars,
      onComplete: () => {
        this.animations.delete(tween);
        userComplete?.call(tween);
      },
    });
    tween.timeScale(this.timeScale);
    tween.data = this.label;
    this.animations.add(tween);
    return tween;
  }

  delay(seconds: number, callback: () => void): gsap.core.Tween {
    const call = gsap.delayedCall(Math.max(0, seconds), () => {
      this.animations.delete(call);
      callback();
    });
    call.timeScale(this.timeScale);
    call.data = this.label;
    this.animations.add(call);
    return call;
  }

  /**
   * Stops an animation now and removes it from GSAP a moment later.
   *
   * Cancelling usually happens inside another animation's callback (a reel stops from its own
   * loop `onRepeat`, the loop starts from the intro `onComplete`). Killing a tween while GSAP is
   * walking its root timeline unlinks it from the list being iterated, and every animation after
   * it skips that frame: other reels freeze for one frame and their phases drift apart.
   * Pausing is safe mid-render; the actual kill runs on a zero-delay sweep after the walk.
   */
  cancel(animation: Animation | null | undefined): void {
    if (!animation) return;
    this.retire(animation);
  }

  /** Cancels only the animations that target the given object. */
  killTarget(target: object): void {
    for (const animation of [...this.animations]) {
      if (animation instanceof gsap.core.Tween && animation.targets().includes(target)) this.retire(animation);
    }
  }

  private readonly retired = new Set<Animation>();
  private sweep: gsap.core.Tween | null = null;

  private retire(animation: Animation): void {
    animation.pause();
    this.animations.delete(animation);
    this.retired.add(animation);
    if (!this.sweep) this.sweep = gsap.delayedCall(0, () => this.flushRetired());
  }

  private flushRetired(): void {
    for (const animation of this.retired) animation.kill();
    this.retired.clear();
    this.sweep = null;
  }

  setTimeScale(value: number): void {
    this.timeScale = value;
    for (const animation of this.animations) animation.timeScale(value);
  }

  /** Immediate teardown (reset / rebuild / destroy are never called from inside a GSAP render). */
  killAll(): void {
    for (const animation of this.animations) animation.kill();
    this.animations.clear();
    this.sweep?.kill();
    this.flushRetired();
    for (const handle of [...this.tickers]) handle.kill();
  }

  get activeCount(): number {
    return this.animations.size + this.tickers.size;
  }
}

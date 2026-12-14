import { Container, Graphics } from 'pixi.js';
import { makeAutoObservable, observable } from 'mobx';
import { Scheduler } from '../core/Scheduler';
import type { IntroParams, LoopParams, StopParams } from '../animation/AnimationParamsCache';
import type { SlotIcon } from '../symbols/SlotIcon';

/** Which icons the twin currently holds, keyed by icon, valued by slot index. */
export class UpperLayerReelStore {
  readonly capturedIcons = observable.map<SlotIcon, number>(undefined, { deep: false });

  constructor(readonly index: number) {
    makeAutoObservable(this, { index: false, capturedIcons: false }, { autoBind: true });
  }

  get capturedCount(): number {
    return this.capturedIcons.size;
  }

  hasIcon(icon: SlotIcon): boolean {
    return this.capturedIcons.has(icon);
  }

  setCaptured(icon: SlotIcon, slot: number): void {
    this.capturedIcons.set(icon, slot);
  }

  remove(icon: SlotIcon): void {
    this.capturedIcons.delete(icon);
  }

  drainAll(): [SlotIcon, number][] {
    const entries = [...this.capturedIcons.entries()];
    this.capturedIcons.clear();
    return entries;
  }
}

/**
 * Unmasked twin of a reel, living in the upper layer above the board frame.
 * It has the same slot layout as the reel strip and replays the same tweens with the same
 * parameters in the same frame, so its `y` is frame-locked with the reel. Reparenting an icon
 * between `reel.iconContainers[i]` and `twin.iconContainers[i]` therefore never moves it on screen.
 */
export class UpperLayerReelView {
  readonly window = new Container();
  readonly strip = new Container();
  readonly iconContainers: Container[] = [];
  readonly scheduler: Scheduler;
  private readonly outline = new Graphics();
  private anim: gsap.core.Tween | null = null;

  constructor(
    readonly index: number,
    slotPositions: readonly { x: number; y: number }[],
    private readonly windowSize: { width: number; height: number },
    startY: number,
  ) {
    this.scheduler = new Scheduler(`upper-${index}`);
    this.window.label = `UpperLayerReel#${index}`;
    slotPositions.forEach((pos, i) => {
      const slot = new Container();
      slot.label = `upper.iconContainer#${i}`;
      slot.position.set(pos.x, pos.y);
      this.iconContainers.push(slot);
      this.strip.addChild(slot);
    });
    this.strip.y = startY;
    this.window.addChild(this.strip, this.outline);
  }

  get stripY(): number {
    return this.strip.y;
  }

  setOrigin(x: number, y: number): void {
    this.window.position.set(x, y);
  }

  playIntroMove({ posEndIntro, duration }: IntroParams): void {
    this.cancel();
    this.anim = this.scheduler.tween(this.strip, { y: posEndIntro, duration, ease: 'power1.out' });
  }

  /** Same loop as the reel, advanced to the reel's current y: both wrap on the same frame. */
  playLoop({ posStart, posEnd, duration }: LoopParams, fromY: number): void {
    this.cancel();
    const from = Math.min(posEnd, Math.max(posStart, fromY));
    const tween = this.scheduler.fromTo(this.strip, { y: posStart }, { y: posEnd, duration, ease: 'none', repeat: -1 });
    tween.progress((from - posStart) / (posEnd - posStart));
    this.anim = tween;
  }

  speedUpStop(factor: number): void {
    if (!this.anim || this.anim.repeat() === -1) return;
    this.anim.timeScale(this.anim.timeScale() * factor);
  }

  /**
   * The stop must start from the reel's exact `y`. The reel calls stop from inside its own loop
   * `onRepeat`, i.e. after its strip already wrapped to `posStart`, while the twin's loop tween may
   * not have wrapped yet in the same tick. Starting from the twin's own `y` would send it along a
   * different path (up to a whole loop apart) and make captured icons jump.
   */
  playStop(params: StopParams, fromY: number): void {
    this.cancel();
    this.strip.y = fromY;
    this.anim = this.scheduler.tween(this.strip, {
      y: params.posEndStop,
      duration: params.duration,
      ease: params.ease,
      onComplete: () => {
        this.anim = null;
        this.strip.y = params.posEndStop;
      },
    });
  }

  retimeLoop(duration: number, progress: number): void {
    const anim = this.anim;
    if (!anim || anim.repeat() !== -1) return;
    anim.duration(duration);
    anim.progress(progress);
  }

  snapTo(y: number): void {
    this.cancel();
    this.strip.y = y;
  }

  setDebug(show: boolean): void {
    this.outline.clear();
    if (!show) return;
    this.outline
      .rect(-6, -6, this.windowSize.width + 12, this.windowSize.height + 12)
      .stroke({ width: 2, color: 0xff6ec7, alpha: 0.95 });
  }

  cancel(): void {
    this.scheduler.cancel(this.anim);
    this.anim = null;
  }

  destroy(): void {
    this.cancel();
    this.scheduler.killAll();
    // Captured icons belong to the reel; they are returned before the twin is destroyed.
    this.window.destroy({ children: true });
  }
}

export class UpperLayerReelController {
  readonly store: UpperLayerReelStore;

  constructor(readonly view: UpperLayerReelView) {
    this.store = new UpperLayerReelStore(view.index);
  }

  captureIconFromReel(slot: number, icon: SlotIcon): boolean {
    if (this.store.hasIcon(icon)) return false;
    const target = this.view.iconContainers[slot];
    if (!target) return false;
    icon.moveTo(target);
    this.store.setCaptured(icon, slot);
    return true;
  }

  /** Every captured icon goes back to its own reel slot. */
  releaseAllToReel(): void {
    for (const [icon] of this.store.drainAll()) {
      icon.resetTransform();
      icon.changeToActualParent();
    }
  }

  /** Stale sweep: captured icons whose symbol no longer changes layer return to the reel first. */
  releaseStale(isLayerChanging: (icon: SlotIcon) => boolean): void {
    for (const [icon] of [...this.store.capturedIcons.entries()]) {
      if (isLayerChanging(icon)) continue;
      this.store.remove(icon);
      icon.changeToActualParent();
    }
  }

  dispose(): void {
    this.releaseAllToReel();
    this.view.destroy();
  }
}

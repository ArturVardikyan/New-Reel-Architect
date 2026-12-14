import { Container, Graphics } from 'pixi.js';
import type { ReelParams, SymbolId } from '../config/types';
import { Scheduler } from '../core/Scheduler';
import { SlotIcon, type SlotChange } from '../symbols/SlotIcon';
import type { SymbolTextureSource } from '../symbols/SymbolTextureFactory';
import { stripGeometry, type IntroParams, type LoopParams, type StopParams } from '../animation/AnimationParamsCache';

/**
 * Debug band colours. The last block is always a copy of block 0, so it is drawn exactly like
 * block 0 (same colour, same labels): when the loop wraps and the copy takes the place of the
 * original, the picture in the window does not change at all.
 */
const BLOCK_COLORS = { first: 0x2f6bff, visible: 0x18c29c, filler: 0xa86bff };
const BLOCK_LETTERS = 'ABCDEFG';

export interface PlayStopOptions {
  readonly params: StopParams;
  readonly data: readonly SymbolId[];
  readonly dropOnLand: boolean;
  readonly onStart: () => void;
  readonly onProgress: (progress: number) => void;
  readonly onComplete: () => void;
}

/**
 * Pixi view of one reel in the block-strip architecture.
 *
 *   window (positioned on the board, owns the mask of exactly this reel)
 *   └─ strip (the moving container)
 *      ├─ iconContainer[0 .. V-1]          block 0       – receives new symbols
 *      ├─ iconContainer[V .. 2V-1]         block 1       – the visible block (result lands here)
 *      ├─ …                                blocks 2…B-2  – random fillers (B > 3)
 *      └─ iconContainer[(B-1)V .. BV-1]    block B-1     – copy buffer
 *
 * Loop: the strip tweens from `posStart` (last block visible) to `posEnd` (block 0 visible) with
 * `repeat: -1`. On every repeat, block 0 (which just scrolled into view) is copied to the last
 * block, so the jump back to `posStart` is invisible; the other blocks get new symbols.
 * Stop: block 0 is copied down again, the result is written into block 1 and one eased tween
 * scrolls the strip from `posStart` to `startY`.
 *
 * Seamlessness rules (verified frame by frame in seamless.test.ts):
 *  - a slot only changes while it is completely outside the window;
 *  - symbol work for a new spin happens at rest, before the wind-up moves the strip;
 *  - the loop never jumps at its start: it continues from wherever the wind-up left the strip;
 *  - every stop (turbo and force included) starts on a loop boundary, never mid-loop.
 */
export class ReelView {
  readonly window = new Container();
  readonly strip = new Container();
  readonly iconContainers: Container[] = [];
  readonly icons: SlotIcon[] = [];
  readonly scheduler: Scheduler;
  readonly visibleRows: number;
  readonly iconsInReel: number;
  private readonly mask = new Graphics();
  private readonly debugBands = new Graphics();
  private readonly windowOutline = new Graphics();
  private anim: gsap.core.Tween | null = null;
  private readonly startY: number;
  /** Strip debug view: sharp symbols, slot labels and change flashes. */
  private debug = false;

  constructor(
    readonly index: number,
    readonly params: ReelParams,
    textures: SymbolTextureSource,
    private readonly randomSymbol: () => SymbolId,
    initialVisible: readonly SymbolId[],
  ) {
    this.scheduler = new Scheduler(`reel-${index}`);
    this.visibleRows = params.visibleRows;
    this.iconsInReel = params.blocks * params.visibleRows;
    this.startY = stripGeometry(params).startY;

    this.window.label = `Reel#${index}`;
    this.strip.label = `Reel#${index}.strip`;
    this.strip.addChild(this.debugBands);
    for (let i = 0; i < this.iconsInReel; i++) {
      const slot = new Container();
      slot.label = `iconContainer#${i}`;
      slot.y = i * params.iconHeight;
      this.iconContainers.push(slot);
      this.strip.addChild(slot);
      this.icons.push(new SlotIcon(textures, i, slot, params.iconWidth, params.iconHeight));
    }
    this.mask.rect(0, 0, params.iconWidth, this.visibleRows * params.iconHeight).fill({ color: 0xffffff });
    this.window.addChild(this.strip, this.mask, this.windowOutline);
    this.strip.mask = this.mask;
    this.reset(initialVisible);
  }

  get visibleIconIndexes(): number[] {
    return Array.from({ length: this.visibleRows }, (_, i) => this.visibleRows + i);
  }

  get visibleIcons(): SlotIcon[] {
    return this.visibleIconIndexes.map((i) => this.icons[i]);
  }

  get progress(): number {
    return this.anim?.progress() ?? 0;
  }

  get stripY(): number {
    return this.strip.y;
  }

  setOrigin(x: number, y: number): void {
    this.window.position.set(x, y);
  }

  // ------------------------------------------------------------------ animation

  /**
   * Called at rest, before anything moves: only the visible block is on screen, so the copy
   * buffer and every hidden block can be rewritten without the player seeing it.
   */
  prepareSpin(): void {
    this.setAllRenderable();
    this.cancelAnim();
    this.setRandomSymbolsOnStart();
  }

  playIntroMove({ posEndIntro, duration }: IntroParams, onComplete: () => void): void {
    this.cancelAnim();
    this.anim = this.scheduler.tween(this.strip, {
      y: posEndIntro,
      duration,
      ease: 'power1.out',
      onComplete: () => {
        this.anim = null;
        onComplete();
      },
    });
  }

  /**
   * The repeating loop tween is created already advanced to the strip's current position, so the
   * loop starts exactly where the wind-up (or the rest position) left it: no jump, no empty band,
   * and its first `onRepeat` lands on the real loop boundary.
   */
  playLoop({ posStart, posEnd, duration }: LoopParams, onRepeat: () => void, onStart: () => void): void {
    this.cancelAnim();
    this.setState('blur');
    const from = Math.min(posEnd, Math.max(posStart, this.strip.y));
    const tween = this.scheduler.fromTo(this.strip, { y: posStart }, { y: posEnd, duration, ease: 'none', repeat: -1, onStart, onRepeat });
    tween.progress((from - posStart) / (posEnd - posStart));
    this.anim = tween;
  }

  /** Starts on a loop boundary (the strip is at `posStart`), so nothing visible is rewritten. */
  playStop(o: PlayStopOptions): void {
    this.cancelAnim();
    this.setResponseSymbols(o.data);
    let dropped = false;
    const tween = this.scheduler.tween(this.strip, {
      y: o.params.posEndStop,
      duration: o.params.duration,
      ease: o.params.ease,
      onStart: o.onStart,
      onUpdate: () => {
        const p = tween.progress();
        if (!dropped && o.dropOnLand && p >= o.params.landAt) {
          dropped = true;
          for (const icon of this.visibleIcons) {
            icon.playDrop(this.scheduler, 0.22);
            if (icon.isSpecial) icon.playLandBurst(this.scheduler, 0.55);
          }
        }
        o.onProgress(p);
      },
      onComplete: () => {
        this.anim = null;
        this.strip.y = o.params.posEndStop;
        o.onComplete();
      },
    });
    this.anim = tween;
  }

  /** Force stop during a running stop: the same tween just plays faster, nothing jumps. */
  speedUpStop(factor: number): void {
    if (!this.anim || this.anim.repeat() === -1) return;
    this.anim.timeScale(this.anim.timeScale() * factor);
  }

  /** Changes the duration of the running loop tween without changing its phase. */
  retimeLoop(duration: number): number | null {
    const anim = this.anim;
    if (!anim || anim.repeat() !== -1) return null;
    const progress = anim.progress();
    anim.duration(duration);
    anim.progress(progress);
    return progress;
  }

  // ------------------------------------------------------------------ symbol management

  /** Before the spin: visible block → copy buffer; block 0 and the fillers get new symbols. */
  setRandomSymbolsOnStart(): void {
    const V = this.visibleRows;
    const last = this.iconsInReel - V;
    const snapshot = this.visibleIconIndexes.map((i) => this.icons[i].iconNumber);
    snapshot.forEach((id, k) => this.change(last + k, id, 'copy'));
    for (let i = 0; i < V; i++) this.change(i, this.randomSymbol(), 'random');
    for (let i = 2 * V; i < last; i++) this.change(i, this.randomSymbol(), 'random');
  }

  /** On every loop repeat: block 0 (just scrolled in) → copy buffer; blocks 0 … B-2 get new symbols. */
  updateLoopSymbols(): void {
    const V = this.visibleRows;
    const last = this.iconsInReel - V;
    const snapshot = Array.from({ length: V }, (_, k) => this.icons[k].iconNumber);
    for (let i = 0; i < last; i++) this.change(i, this.randomSymbol(), 'random', 'blur');
    snapshot.forEach((id, k) => this.change(last + k, id, 'copy', 'blur'));
  }

  /** Stop: block 0 → copy buffer (continuity at posStart), the result → block 1. */
  setResponseSymbols(data: readonly SymbolId[]): void {
    const V = this.visibleRows;
    const last = this.iconsInReel - V;
    const snapshot = Array.from({ length: V }, (_, k) => this.icons[k].iconNumber);
    snapshot.forEach((id, k) => this.change(last + k, id, 'copy', 'idle'));
    this.visibleIconIndexes.forEach((iconIdx, row) => this.change(iconIdx, data[row], 'result', 'idle'));
  }

  visibleSymbols(): SymbolId[] {
    return this.visibleIcons.map((icon) => icon.iconNumber);
  }

  // ------------------------------------------------------------------ lifecycle & debug

  reset(visible: readonly SymbolId[]): void {
    this.cancelAnim();
    this.scheduler.killAll();
    for (const icon of this.icons) {
      icon.changeToActualParent();
      icon.resetTransform();
      icon.changeIcon(this.randomSymbol(), 'idle');
    }
    this.visibleIconIndexes.forEach((iconIdx, row) => this.icons[iconIdx].changeIcon(visible[row], 'idle'));
    this.strip.y = this.startY;
  }

  setState(state: 'idle' | 'blur'): void {
    for (const icon of this.icons) icon.changeState(state);
  }

  /** At rest only the visible block needs to render. */
  cullOffscreen(on: boolean): number {
    const visible = new Set(this.visibleIconIndexes);
    let culled = 0;
    this.icons.forEach((icon, i) => {
      const render = !on || visible.has(i) || !icon.isAtActualParent;
      icon.renderable = render;
      if (!render) culled++;
    });
    return culled;
  }

  /**
   * Strip debug view: no mask, coloured block bands, readable (sharp) symbols, a slot index on
   * every icon and a flash on every replace / copy / result write.
   */
  setDebug(showStrip: boolean): void {
    this.debug = showStrip;
    this.strip.mask = showStrip ? null : this.mask;
    this.mask.visible = !showStrip;
    this.debugBands.clear();
    this.windowOutline.clear();
    const V = this.visibleRows;
    this.icons.forEach((icon, i) => {
      icon.setSharp(showStrip);
      icon.setDebugLabel(showStrip ? this.slotName(i) : null);
    });
    if (!showStrip) return;
    const { iconWidth: w, iconHeight: h, blocks } = this.params;
    for (let b = 0; b < blocks; b++) {
      const color = b === 0 || b === blocks - 1 ? BLOCK_COLORS.first : b === 1 ? BLOCK_COLORS.visible : BLOCK_COLORS.filler;
      this.debugBands.rect(2, b * V * h + 2, w - 4, V * h - 4).fill({ color, alpha: 0.16 }).stroke({ width: 2, color, alpha: 0.7 });
    }
    this.windowOutline.rect(-3, -3, w + 6, V * h + 6).stroke({ width: 3, color: 0xffffff, alpha: 0.9 });
  }

  destroy(): void {
    this.cancelAnim();
    this.scheduler.killAll();
    for (const icon of this.icons) icon.setDebugLabel(null);
    this.strip.mask = null;
    this.window.destroy({ children: true });
    this.icons.length = 0;
    this.iconContainers.length = 0;
  }

  /** Debug name of a slot: block letter + row. The copy block reuses block 0 names (A1, A2, …). */
  private slotName(slot: number): string {
    const V = this.visibleRows;
    const block = Math.floor(slot / V);
    const letter = block === this.params.blocks - 1 ? BLOCK_LETTERS[0] : BLOCK_LETTERS[block];
    return `${letter}${(slot % V) + 1}`;
  }

  private change(slot: number, id: SymbolId, kind: SlotChange, state?: 'idle' | 'blur'): void {
    const icon = this.icons[slot];
    icon.changeIcon(id, state);
    if (this.debug) icon.flash(kind, this.scheduler);
  }

  private setAllRenderable(): void {
    for (const icon of this.icons) icon.renderable = true;
  }

  private cancelAnim(): void {
    this.scheduler.cancel(this.anim);
    this.anim = null;
  }
}

import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { SymbolId } from '../config/types';
import type { Scheduler } from '../core/Scheduler';
import type { SymbolTextureSource } from './SymbolTextureFactory';

export type IconState = 'idle' | 'blur' | 'drop';

/** What just happened to a slot; shown as a coloured flash in the strip debug view. */
export type SlotChange = 'random' | 'copy' | 'result';

const CHANGE_COLORS: Readonly<Record<SlotChange, number>> = { random: 0x5b8cff, copy: 0x9fc0ff, result: 0x4fe3a1 };

/**
 * One symbol living inside one icon slot (`iconContainer`) of a reel strip.
 *
 * The icon remembers its *actual parent* — the slot it belongs to — so it can be lent to
 * another layer (upper-layer twin) and returned with `changeToActualParent()` without any
 * coordinate math: the twin slots share the exact same local positions.
 */
export class SlotIcon extends Container {
  private readonly sprite = new Sprite();
  /** Landing burst for special symbols; created once and reused so the scene never grows. */
  private readonly burst = new Graphics();
  /** Debug-only outline that flashes when the slot gets a new, copied or result symbol. */
  private readonly mark = new Graphics();
  private slotBadge: Text | null = null;
  /** Debug view: always show the sharp texture so symbols stay readable while spinning. */
  private sharp = false;
  private readonly cellWidth: number;
  private readonly cellHeight: number;
  private symbolId: SymbolId = 0;
  private iconState: IconState = 'idle';

  constructor(
    private readonly textures: SymbolTextureSource,
    readonly slotIndex: number,
    private readonly actualParent: Container,
    cellWidth: number,
    cellHeight: number,
  ) {
    super();
    this.label = `SlotIcon#${slotIndex}`;
    this.sprite.anchor.set(0.5);
    // Textures are baked once at the largest cell size and scaled down to this cell.
    this.sprite.scale.set(Math.min(cellWidth / textures.width, cellHeight / textures.height));
    this.position.set(cellWidth / 2, cellHeight / 2);
    const radius = Math.min(cellWidth, cellHeight) * 0.42;
    this.burst
      .circle(0, 0, radius)
      .fill({ color: 0xffd84a, alpha: 0.22 })
      .stroke({ width: Math.max(3, radius * 0.1), color: 0xffe98a, alpha: 0.95 });
    this.burst.visible = false;
    this.mark.visible = false;
    this.cellWidth = cellWidth;
    this.cellHeight = cellHeight;
    this.addChild(this.burst, this.sprite, this.mark);
    actualParent.addChild(this);
  }

  get iconNumber(): SymbolId {
    return this.symbolId;
  }

  get state(): IconState {
    return this.iconState;
  }

  get isSpecial(): boolean {
    return this.textures.isSpecial(this.symbolId);
  }

  /** Expanding golden ring behind the symbol plus a short pop: the landing moment of a special. */
  playLandBurst(scheduler: Scheduler, duration: number): void {
    const b = this.burst;
    scheduler.killTarget(b);
    scheduler.killTarget(b.scale);
    b.visible = true;
    b.alpha = 1;
    b.scale.set(0.55);
    scheduler.tween(b.scale, { x: 1.75, y: 1.75, duration, ease: 'power2.out' });
    scheduler.tween(b, {
      alpha: 0,
      duration,
      ease: 'power1.in',
      onComplete: () => {
        b.visible = false;
      },
    });
  }

  setSharp(on: boolean): void {
    if (this.sharp === on) return;
    this.sharp = on;
    this.applyTexture();
  }

  /**
   * Flashes the slot: blue fill = replaced by a new symbol, thin light-blue outline = copied (same
   * symbol, so it must not look like a change), green = result written.
   */
  flash(kind: SlotChange, scheduler: Scheduler): void {
    const w = this.cellWidth;
    const h = this.cellHeight;
    const color = CHANGE_COLORS[kind];
    this.mark
      .clear()
      .roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 10)
      .fill({ color, alpha: kind === 'copy' ? 0 : 0.2 })
      .stroke({ width: kind === 'copy' ? 2 : 4, color, alpha: kind === 'copy' ? 0.8 : 1 });
    scheduler.killTarget(this.mark);
    this.mark.visible = true;
    this.mark.alpha = 1;
    scheduler.tween(this.mark, {
      alpha: 0,
      duration: 0.9,
      ease: 'power1.in',
      onComplete: () => {
        this.mark.visible = false;
      },
    });
  }

  /** Slot index badge for the debug view; the Text is destroyed (with its texture) when hidden. */
  setDebugLabel(text: string | null): void {
    if (text === null) {
      this.slotBadge?.destroy(true);
      this.slotBadge = null;
      return;
    }
    if (!this.slotBadge) {
      this.slotBadge = new Text({
        text,
        style: { fontFamily: 'Consolas, monospace', fontSize: Math.max(11, Math.round(this.cellHeight * 0.13)), fill: 0xffffff, stroke: { color: 0x000000, width: 3 } },
      });
      this.slotBadge.position.set(-this.cellWidth / 2 + 6, -this.cellHeight / 2 + 4);
      this.addChild(this.slotBadge);
    } else {
      this.slotBadge.text = text;
    }
  }

  get isAtActualParent(): boolean {
    return this.parent === this.actualParent;
  }

  changeIcon(id: SymbolId, state: IconState = this.iconState): void {
    this.symbolId = id;
    this.iconState = state;
    this.applyTexture();
  }

  changeState(state: IconState): void {
    if (this.iconState === state) return;
    this.iconState = state;
    this.applyTexture();
  }

  /**
   * Squash-and-settle played at the landing moment. Both halves are eased tweens starting from
   * the current scale, so the drop never snaps to a squashed shape in a single frame.
   */
  playDrop(scheduler: Scheduler, duration: number): void {
    this.changeState('drop');
    scheduler.killTarget(this.scale);
    scheduler.tween(this.scale, {
      x: 1.07,
      y: 0.92,
      duration: duration * 0.3,
      ease: 'power2.out',
      onComplete: () =>
        scheduler.tween(this.scale, { x: 1, y: 1, duration: duration * 0.7, ease: 'back.out(2.2)', onComplete: () => this.changeState('idle') }),
    });
  }

  moveTo(target: Container): void {
    if (this.parent !== target) target.addChild(this);
  }

  changeToActualParent(): void {
    this.moveTo(this.actualParent);
  }

  resetTransform(): void {
    this.scale.set(1);
    this.burst.visible = false;
  }

  private applyTexture(): void {
    this.sprite.texture = this.textures.get(this.symbolId, this.iconState === 'blur' && !this.sharp);
  }
}

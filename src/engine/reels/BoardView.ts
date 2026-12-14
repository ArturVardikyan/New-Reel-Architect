import { Container, Graphics, Rectangle } from 'pixi.js';
import { Scheduler } from '../core/Scheduler';

export interface UnitLayout {
  /** Index inside the board; also the stop order. */
  readonly index: number;
  readonly column: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const PADDING = 14;

/**
 * Board view shared by the main board and small-reel boards. Layer order (bottom → top):
 *
 *   backplates · reels (each reel window carries its own mask) · frame · fx · upper (twins)
 *
 * Because every reel masks only its own window, the buffer blocks of a cell can never show up
 * inside the neighbouring cell.
 */
export class BoardView {
  readonly root = new Container();
  readonly reelsLayer = new Container();
  readonly upperLayer = new Container();
  readonly scheduler: Scheduler;
  private readonly backplates = new Graphics();
  private readonly frame = new Graphics();
  private readonly fx = new Container();
  private readonly glows = new Map<number, Graphics>();
  private readonly markers = new Map<number, Graphics>();
  /** Panel-to-canvas link: outlines the units a hovered setting affects. Created once, redrawn. */
  private readonly highlight = new Graphics();

  constructor(
    readonly name: string,
    readonly units: readonly UnitLayout[],
    readonly width: number,
    readonly height: number,
    onUnitTap: ((unit: number) => void) | null,
  ) {
    this.scheduler = new Scheduler(`board-${name}`);
    this.root.label = `Board(${name})`;
    this.reelsLayer.label = 'ReelsLayer';
    this.upperLayer.label = 'UpperLayer';
    this.fx.label = 'FxLayer';

    this.backplates
      .roundRect(-PADDING, -PADDING, width + PADDING * 2, height + PADDING * 2, 18)
      .fill({ color: 0x0d1220 })
      .stroke({ width: 2, color: 0x2a3550 });
    for (const u of units) {
      this.backplates.roundRect(u.x, u.y, u.width, u.height, 10).fill({ color: 0x151c2e });
      this.frame.roundRect(u.x - 2, u.y - 2, u.width + 4, u.height + 4, 10).stroke({ width: 4, color: 0x3d4c74 });
    }
    this.highlight.label = 'Highlight';
    this.root.addChild(this.backplates, this.reelsLayer, this.frame, this.fx, this.upperLayer, this.highlight);

    if (onUnitTap) {
      for (const u of units) {
        const hit = new Container();
        hit.label = `HitArea#${u.index}`;
        hit.eventMode = 'static';
        hit.cursor = 'pointer';
        hit.hitArea = new Rectangle(u.x, u.y, u.width, u.height);
        hit.on('pointertap', () => onUnitTap(u.index));
        this.fx.addChild(hit);
      }
    }
  }

  setStretchGlow(unit: number, on: boolean): void {
    const existing = this.glows.get(unit);
    if (!on) {
      if (existing) {
        this.scheduler.killTarget(existing);
        existing.destroy();
        this.glows.delete(unit);
      }
      return;
    }
    if (existing) return;
    const u = this.units[unit];
    const glow = new Graphics();
    glow.label = `StretchGlow#${unit}`;
    for (let i = 0; i < 4; i++) {
      const pad = 4 + i * 5;
      glow
        .roundRect(u.x - pad, u.y - pad, u.width + pad * 2, u.height + pad * 2, 12 + i * 3)
        .stroke({ width: 4, color: 0xffc94a, alpha: 0.55 - i * 0.12 });
    }
    glow.alpha = 0.35;
    this.fx.addChild(glow);
    this.glows.set(unit, glow);
    this.scheduler.tween(glow, { alpha: 1, duration: 0.3, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  setFixedMarker(unit: number, fixed: boolean): void {
    const existing = this.markers.get(unit);
    if (!fixed) {
      existing?.destroy();
      this.markers.delete(unit);
      return;
    }
    if (existing) return;
    const u = this.units[unit];
    const marker = new Graphics();
    marker.label = `FixedMarker#${unit}`;
    marker.roundRect(u.x + 3, u.y + 3, u.width - 6, u.height - 6, 9).stroke({ width: 3, color: 0x4fe3a1, alpha: 0.95 });
    marker.roundRect(u.x + u.width - 28, u.y + 8, 20, 12, 3).fill({ color: 0x4fe3a1 });
    this.fx.addChildAt(marker, 0);
    this.markers.set(unit, marker);
  }

  setHighlight(units: readonly number[] | null, color = 0x4fd1ff): void {
    this.scheduler.killTarget(this.highlight);
    this.highlight.clear();
    this.highlight.alpha = 1;
    if (!units || units.length === 0) return;
    for (const index of units) {
      const u = this.units[index];
      if (!u) continue;
      this.highlight
        .roundRect(u.x - 7, u.y - 7, u.width + 14, u.height + 14, 12)
        .fill({ color, alpha: 0.1 })
        .stroke({ width: 4, color, alpha: 0.95 });
    }
    // One calm fade-in. A looping pulse read as flicker while the pointer travels over the panel.
    this.highlight.alpha = 0;
    this.scheduler.tween(this.highlight, { alpha: 1, duration: 0.18, ease: 'power1.out' });
  }

  clearOverlays(): void {
    for (const unit of [...this.glows.keys()]) this.setStretchGlow(unit, false);
  }

  destroy(): void {
    this.scheduler.killAll();
    this.glows.clear();
    this.markers.clear();
    this.root.destroy({ children: true });
  }
}

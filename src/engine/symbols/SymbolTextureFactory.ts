import { BlurFilter, Container, Rectangle, Sprite, type Renderer, type Texture } from 'pixi.js';
import type { SymbolId, SymbolShapeDef } from '../config/types';
import { drawSymbolArt } from './SymbolArt';

/**
 * What the reels need from a symbol texture provider. The engine depends on this interface,
 * so tests (or another art pipeline) can supply textures without a GPU renderer.
 */
export interface SymbolTextureSource {
  readonly width: number;
  readonly height: number;
  readonly textureCount: number;
  get(id: SymbolId, blurred?: boolean): Texture;
  isSpecial(id: SymbolId): boolean;
  destroy(): void;
}

interface SymbolTextures {
  readonly normal: Texture;
  readonly blur: Texture;
}

/**
 * Draws every symbol procedurally (see SymbolArt) and bakes it into two textures: a sharp one and a
 * vertically motion-blurred one used while the reel is at full speed.
 *
 * All intermediate display objects (including the Text used for the glyph) are destroyed
 * right after baking; the baked textures are owned by the factory and released in `destroy()`.
 */
export class SymbolTextureFactory implements SymbolTextureSource {
  private readonly textures = new Map<SymbolId, SymbolTextures>();

  constructor(
    private readonly renderer: Renderer,
    readonly symbols: readonly SymbolShapeDef[],
    readonly width: number,
    readonly height: number,
  ) {
    for (const symbol of symbols) this.textures.set(symbol.id, this.bake(symbol));
  }

  get(id: SymbolId, blurred = false): Texture {
    const entry = this.textures.get(id);
    if (!entry) throw new Error(`Unknown symbol id ${id}`);
    return blurred ? entry.blur : entry.normal;
  }

  isSpecial(id: SymbolId): boolean {
    return this.symbols.find((s) => s.id === id)?.special ?? false;
  }

  get textureCount(): number {
    return this.textures.size * 2;
  }

  destroy(): void {
    for (const { normal, blur } of this.textures.values()) {
      normal.destroy(true);
      blur.destroy(true);
    }
    this.textures.clear();
  }

  private bake(symbol: SymbolShapeDef): SymbolTextures {
    const frame = new Rectangle(0, 0, this.width, this.height);
    const art = this.drawSymbol(symbol);
    const normal = this.renderer.generateTexture({ target: art, frame, antialias: true });
    art.destroy({ children: true });

    const blurSource = new Sprite(normal);
    const blur = new BlurFilter({ strength: 0, quality: 3 });
    blur.strengthX = 0;
    blur.strengthY = Math.round(this.height * 0.09);
    blurSource.filters = [blur];
    blurSource.alpha = 0.92;
    const holder = new Container();
    holder.addChild(blurSource);
    const blurred = this.renderer.generateTexture({ target: holder, frame, antialias: true });
    blurSource.filters = [];
    blur.destroy();
    holder.destroy({ children: true });

    return { normal, blur: blurred };
  }

  private drawSymbol(symbol: SymbolShapeDef): Container {
    return drawSymbolArt(symbol.art, this.width, this.height);
  }
}

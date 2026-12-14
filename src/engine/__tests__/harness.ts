import { Container, Texture, type Renderer } from 'pixi.js';
import { gsap } from 'gsap';
import { ReelEngine } from '../ReelEngine';
import { mergeConfig } from '../config/mergeConfig';
import { DEFAULT_CONFIG } from '../config/defaults';
import type { DeepPartial, ReelEngineConfig, SymbolId, SymbolShapeDef } from '../config/types';
import type { SymbolTextureSource } from '../symbols/SymbolTextureFactory';
import { SeededResultProvider } from '../result/ResultProvider';
import type { EngineEvents } from '../events';

/** Texture source without a GPU: every symbol shares the white texture. */
export class FakeTextures implements SymbolTextureSource {
  constructor(
    private readonly symbols: readonly SymbolShapeDef[],
    readonly width: number,
    readonly height: number,
  ) {}

  get textureCount(): number {
    return this.symbols.length * 2;
  }

  get(): Texture {
    return Texture.WHITE;
  }

  isSpecial(id: SymbolId): boolean {
    return this.symbols.find((s) => s.id === id)?.special ?? false;
  }

  destroy(): void {}
}

/**
 * Deterministic time: GSAP's own ticker no longer drives the root timeline; tests advance it
 * frame by frame with `advance()`, so every run sees exactly the same sequence of frames.
 */
export class ManualClock {
  private time: number;
  private frameHooks: (() => void)[] = [];

  constructor() {
    gsap.ticker.remove(gsap.updateRoot);
    gsap.ticker.lagSmoothing(0);
    // Continue from the root timeline's own time: earlier tests already moved it forward in
    // simulated time, and going backwards would freeze every tween created by this test.
    this.time = Math.max(gsap.ticker.time, gsap.globalTimeline.time());
  }

  onFrame(hook: () => void): () => void {
    this.frameHooks.push(hook);
    return () => (this.frameHooks = this.frameHooks.filter((h) => h !== hook));
  }

  advance(seconds: number, fps = 60): void {
    const step = 1 / fps;
    for (let t = 0; t < seconds; t += step) this.frame(step);
  }

  frame(step = 1 / 60): void {
    this.time += step;
    gsap.updateRoot(this.time);
    for (const hook of this.frameHooks) hook();
  }

  /** Runs frames until `done()` is true; fails after `limit` seconds of simulated time. */
  until(done: () => boolean, limit = 30, fps = 60): number {
    let elapsed = 0;
    while (!done()) {
      if (elapsed > limit) throw new Error(`condition not reached within ${limit}s of simulated time`);
      this.frame(1 / fps);
      elapsed += 1 / fps;
    }
    return elapsed;
  }

  dispose(): void {
    gsap.ticker.add(gsap.updateRoot);
  }
}

export function createEngine(patch: DeepPartial<ReelEngineConfig> = {}) {
  const parent = new Container();
  const config = mergeConfig(DEFAULT_CONFIG, patch);
  const engine = new ReelEngine({
    renderer: {} as Renderer,
    parent,
    config: patch,
    textures: (symbols, w, h) => new FakeTextures(symbols, w, h),
  });
  return { engine, parent, config };
}

/** Records every event of the given types, in order. */
export function record<K extends keyof EngineEvents>(engine: ReelEngine, ...types: K[]) {
  const log: { type: K; payload: EngineEvents[K] }[] = [];
  const offs = types.map((type) => engine.events.on(type, (payload) => log.push({ type, payload })));
  return { log, stop: () => offs.forEach((off) => off()) };
}

/**
 * Replays the engine's seeded provider: every unit consumes one column at build time, then every
 * participant consumes one column per response, in set / unit order.
 */
export function replay(engine: ReelEngine) {
  const ref = new SeededResultProvider(engine.symbols, engine.currentConfig.response);
  for (const unit of engine.inspect()) ref.nextColumn(unit.visibleRows);
  return {
    nextGrid(set: string): (SymbolId[] | null)[] {
      return engine
        .inspect()
        .filter((u) => u.set === set)
        .map((u) => (u.flags.isFixed ? null : ref.nextColumn(u.visibleRows)));
    },
  };
}

/** Spins once and runs simulated time until the spin completes. */
export function spinToEnd(engine: ReelEngine, clock: ManualClock, limit = 30) {
  let result: EngineEvents['spin:complete'] | null = null;
  const off = engine.events.on('spin:complete', (p) => (result = p));
  const started = engine.spin();
  clock.until(() => result !== null, limit);
  off();
  return { started, result: result as unknown as EngineEvents['spin:complete'] };
}

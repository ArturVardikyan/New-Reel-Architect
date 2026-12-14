import { Container, type Renderer } from 'pixi.js';
import { gsap } from 'gsap';
import { runInAction } from 'mobx';
import { buildAnimationParamsCache, stripGeometry, type AnimationParamsCache } from './animation/AnimationParamsCache';
import { StopCurveRegistry } from './animation/StopCurve';
import { DEFAULT_CONFIG, SYMBOL_LIBRARY } from './config/defaults';
import { geometryKey, reelTimingKey } from './config/classify';
import { mergeConfig } from './config/mergeConfig';
import type { DeepPartial, ReelEngineConfig, ReelParams, SymbolId } from './config/types';
import { EventBus } from './core/EventBus';
import { Scheduler } from './core/Scheduler';
import type { EngineEvents } from './events';
import { ReelController } from './reel/ReelController';
import { REEL_FLAGS, ReelStore, type ReelFlag, type ReelPhase } from './reel/ReelStore';
import { ReelView } from './reel/ReelView';
import { ActiveReelsStore } from './reels/ActiveReelsStore';
import type { BaseReelsController, ReelUnit } from './reels/BaseReelsController';
import { BoardView, type UnitLayout } from './reels/BoardView';
import { ReelsController } from './reels/ReelsController';
import { SmallReelsController } from './reels/SmallReelsController';
import { SeededResultProvider, type ResultProvider } from './result/ResultProvider';
import { SymbolTextureFactory, type SymbolTextureSource } from './symbols/SymbolTextureFactory';
import { UpperLayerReelController, UpperLayerReelView } from './upperLayer/UpperLayerReel';

export interface UnitSnapshot {
  readonly label: string;
  readonly set: string;
  readonly phase: ReelPhase;
  readonly flags: Readonly<Record<ReelFlag, boolean>>;
  readonly stretchLoopsLeft: number;
  readonly loopRepeats: number;
  readonly iconsInReel: number;
  readonly visibleRows: number;
}

export interface EngineDiagnostics {
  readonly activeSet: string;
  readonly rotating: boolean;
  readonly units: number;
  readonly engineTweens: number;
  readonly gsapGlobalTweens: number;
  readonly displayObjects: number;
  readonly textures: number;
  readonly listeners: number;
  readonly capturedIcons: number;
  readonly culledIcons: number;
  readonly twinDriftPx: number;
  readonly curves: number;
  readonly spinId: number;
}

export type HighlightTarget = { readonly kind: 'reels' } | { readonly kind: 'reel'; readonly index: number } | { readonly kind: 'upper' } | { readonly kind: 'boards' };

export interface ReelEngineOptions {
  readonly renderer: Renderer;
  readonly parent: Container;
  readonly config?: DeepPartial<ReelEngineConfig>;
  readonly resultProvider?: (config: ReelEngineConfig, symbols: ReelEngine['symbols']) => ResultProvider;
  /** Replaces the GPU-baked symbol textures (headless tests, external art pipelines). */
  readonly textures?: (symbols: ReelEngine['symbols'], width: number, height: number) => SymbolTextureSource;
}

interface BuiltSet {
  readonly controller: BaseReelsController;
  readonly units: ReelUnit[];
}

/**
 * Facade of the reel engine. It only needs a Pixi renderer and a parent container.
 *
 * Flow of one spin:
 *   spin() → ActiveReelsStore.setStartSpin → set.spinAll → reel.rotating
 *   (simulated latency) → deliverResponse() → set.stopAll(result) → reel 0 canStop
 *   → domino through inStopAnimation → every reel stopComplete → spin:complete
 */
export class ReelEngine {
  readonly events = new EventBus<EngineEvents>();
  readonly active = new ActiveReelsStore();
  private config: ReelEngineConfig;
  private readonly renderer: Renderer;
  private readonly root = new Container();
  private readonly scheduler = new Scheduler('engine');
  private readonly curves = new StopCurveRegistry();
  private readonly caches = new Map<string, AnimationParamsCache>();
  private viewport = { width: 800, height: 600 };
  private textures: SymbolTextureSource | null = null;
  private provider: ResultProvider;
  private main: BuiltSet | null = null;
  private boards: BuiltSet[] = [];
  private responseTimer: gsap.core.Tween | null = null;
  private spinId = 0;
  private spinStartedAt = 0;
  private offStopped: (() => void) | null = null;
  private destroyed = false;
  private highlightKey: string | null = null;

  constructor(private readonly options: ReelEngineOptions) {
    this.renderer = options.renderer;
    this.config = mergeConfig(DEFAULT_CONFIG, options.config);
    this.provider = this.createProvider();
    this.root.label = 'ReelEngine';
    options.parent.addChild(this.root);
    runInAction(() => this.active.setActiveSet(this.config.activeSet));
    this.offStopped = this.events.on('set:stopped', () => this.checkSpinComplete());
    this.build();
  }

  get currentConfig(): ReelEngineConfig {
    return this.config;
  }

  get symbols() {
    return SYMBOL_LIBRARY.slice(0, this.config.structure.symbolCount);
  }

  get awaitingResponse(): boolean {
    return this.active.spinningSets.some((s) => s.isRotating && !s.store.responseDelivered);
  }

  // ---------------------------------------------------------------- spin flow

  spin(): boolean {
    if (this.active.isRotating) {
      this.events.emit('spin:rejected', { reason: 'reels are still rotating' });
      return false;
    }
    const speed = this.config.timing.speedType;
    if (!this.active.setStartSpin(speed)) {
      this.events.emit('spin:rejected', { reason: this.config.activeSet === 'boards' ? 'every board is complete' : 'nothing to spin' });
      return false;
    }
    this.spinId++;
    this.spinStartedAt = performance.now();
    this.events.emit('spin:start', { spinId: this.spinId, speed, sets: this.active.spinningSets.map((s) => s.name) });
    this.events.emit('trace', { from: 'Engine', to: 'ActiveReelsStore', action: 'setStartSpin' });
    if (!this.config.response.manual) {
      this.responseTimer = this.scheduler.delay(this.config.response.delayMs / 1000, () => {
        this.responseTimer = null;
        this.deliverResponse();
      });
    }
    return true;
  }

  /** Simulated server response: results for every participant of every spinning set. */
  deliverResponse(): void {
    if (!this.awaitingResponse) return;
    this.scheduler.cancel(this.responseTimer);
    this.responseTimer = null;
    const results = new Map<BaseReelsController, Map<number, SymbolId[]>>();
    for (const set of this.active.spinningSets) {
      const map = new Map<number, SymbolId[]>();
      for (const index of set.store.participants) {
        const unit = set.units[index];
        map.set(index, this.provider.nextColumn(unit.view.visibleRows));
      }
      results.set(set, map);
    }
    this.events.emit('spin:response', { spinId: this.spinId, afterMs: performance.now() - this.spinStartedAt });
    this.events.emit('trace', { from: 'Engine', to: 'ActiveReelsStore', action: 'setStopSpin(response)' });
    this.active.setStopSpin((set) => results.get(set) ?? new Map());
  }

  forceStop(): void {
    if (!this.active.isRotating) return;
    this.active.setIsForceStop();
    this.events.emit('spin:force', { spinId: this.spinId });
    this.events.emit('trace', { from: 'Engine', to: 'ActiveReelsStore', action: 'setIsForceStop' });
  }

  reset(): void {
    this.scheduler.cancel(this.responseTimer);
    this.responseTimer = null;
    for (const set of this.allSets()) set.controller.reset((unit) => [...unit.store.symbols]);
    runInAction(() => (this.active.spinningSets = []));
    this.events.emit('engine:reset', { reason: 'manual' });
  }

  /**
   * Panel-to-canvas link: outlines what a setting affects. 'reels' = every main reel, 'reel' = one,
   * 'upper' = the upper-layer twins, 'boards' = every small-reel cell; null clears it.
   */
  highlight(target: HighlightTarget | null): void {
    // Same outline again is a no-op, so moving between fields with one target never restarts it.
    const key = target ? JSON.stringify(target) : null;
    if (key === this.highlightKey) return;
    this.highlightKey = key;
    this.drawHighlight(target);
  }

  private drawHighlight(target: HighlightTarget | null): void {
    const main = this.main?.controller.board;
    for (const set of this.allSets()) set.controller.board.setHighlight(null);
    if (!target) return;
    if (target.kind === 'boards') {
      for (const b of this.boards) b.controller.board.setHighlight(b.units.map((u) => u.layout.index));
      return;
    }
    if (!main || !this.main) return;
    const all = this.main.units.map((u) => u.layout.index);
    if (target.kind === 'reels') main.setHighlight(all);
    else if (target.kind === 'upper') main.setHighlight(all, 0xff6ec7);
    else main.setHighlight([target.index]);
  }

  toggleFixed(boardIndex: number, unit: number): void {
    (this.boards[boardIndex]?.controller as SmallReelsController | undefined)?.toggleFixed(unit);
  }

  releaseFixed(): void {
    for (const b of this.boards) (b.controller as SmallReelsController).releaseAll();
  }

  // ---------------------------------------------------------------- configuration

  configure(patch: DeepPartial<ReelEngineConfig>): void {
    const prev = this.config;
    const next = mergeConfig(prev, patch);
    this.config = next;
    const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

    // 1. Geometry: the only kind of change that needs a new object graph.
    if (geometryKey(prev.structure) !== geometryKey(next.structure)) {
      runInAction(() => this.active.setActiveSet(next.activeSet));
      this.provider = this.createProvider();
      this.rebuild();
      if (prev.activeSet !== next.activeSet) this.events.emit('set:active', { set: next.activeSet });
      this.events.emit('config:applied', { mode: 'rebuild' });
      return;
    }
    // 2. Everything below is live, including for reels that are spinning right now.
    if (prev.response.seed !== next.response.seed || prev.response.specialBoost !== next.response.specialBoost) {
      this.provider = this.createProvider();
    }
    if (prev.activeSet !== next.activeSet) {
      if (this.active.isRotating) this.reset();
      runInAction(() => this.active.setActiveSet(next.activeSet));
      this.applyVisibility();
      this.events.emit('set:active', { set: next.activeSet });
    }
    if (changed(prev.timing, next.timing) || reelTimingKey(prev.structure) !== reelTimingKey(next.structure)) {
      this.rebuildCaches();
      this.applyTimeScale();
      if (prev.timing.speedType !== next.timing.speedType) this.applyLiveSpeed();
      for (const set of this.allSets()) for (const unit of set.units) unit.controller.retimeLoop();
      (this.main?.controller as ReelsController | undefined)?.resumePendingStarts();
    }
    if (prev.response.delayMs !== next.response.delayMs || prev.response.manual !== next.response.manual) this.rescheduleResponse();
    if (changed(prev.debug, next.debug)) this.applyDebug();
    this.events.emit('config:applied', { mode: 'live' });
  }

  rebuild(): void {
    this.teardown();
    this.build();
  }

  resize(width: number, height: number): void {
    this.viewport = { width, height };
    this.fit();
  }

  // ---------------------------------------------------------------- introspection

  inspect(): UnitSnapshot[] {
    const out: UnitSnapshot[] = [];
    for (const set of this.allSets()) {
      for (const unit of set.units) {
        const s = unit.store;
        const flags = Object.fromEntries(REEL_FLAGS.map((f) => [f, Boolean(s[f])])) as Record<ReelFlag, boolean>;
        out.push({
          label: unit.controller.label,
          set: set.controller.name,
          phase: s.phase,
          flags,
          stretchLoopsLeft: s.stretchLoopsLeft,
          loopRepeats: s.loopRepeats,
          iconsInReel: unit.view.iconsInReel,
          visibleRows: unit.view.visibleRows,
        });
      }
    }
    return out;
  }

  animationCache(label: string): AnimationParamsCache | undefined {
    return this.caches.get(label);
  }

  curvePath(name: string): string | undefined {
    return this.curves.path(name);
  }

  diagnostics(): EngineDiagnostics {
    let tweens = this.scheduler.activeCount;
    let captured = 0;
    let culled = 0;
    let drift = 0;
    for (const set of this.allSets()) {
      tweens += set.controller.board.scheduler.activeCount;
      for (const unit of set.units) {
        tweens += unit.view.scheduler.activeCount;
        for (const icon of unit.view.icons) if (!icon.renderable) culled++;
        if (unit.upper) {
          tweens += unit.upper.view.scheduler.activeCount;
          captured += unit.upper.store.capturedCount;
          drift = Math.max(drift, Math.abs(unit.view.stripY - unit.upper.view.stripY), unit.controller.maxStopDriftPx);
        }
      }
    }
    return {
      activeSet: this.config.activeSet,
      rotating: this.active.isRotating,
      units: this.allSets().reduce((n, s) => n + s.units.length, 0),
      engineTweens: tweens,
      gsapGlobalTweens: gsap.globalTimeline.getChildren(true, true, false).length,
      displayObjects: countDisplayObjects(this.root),
      textures: this.textures?.textureCount ?? 0,
      listeners: this.events.listenerCount,
      capturedIcons: captured,
      culledIcons: culled,
      twinDriftPx: Math.round(drift * 100) / 100,
      curves: this.curves.size,
      spinId: this.spinId,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.teardown();
    this.offStopped?.();
    this.scheduler.killAll();
    this.root.destroy({ children: true });
    this.events.emit('engine:destroyed', {});
    this.events.clear();
    this.destroyed = true;
  }

  // ---------------------------------------------------------------- build

  private build(): void {
    const { structure } = this.config;
    const symbols = this.symbols;
    const maxCell = Math.max(...structure.main.reels.map((r) => Math.max(r.iconWidth, r.iconHeight)), structure.small.cell.iconWidth);
    this.textures = this.options.textures
      ? this.options.textures(symbols, maxCell, maxCell)
      : new SymbolTextureFactory(this.renderer, symbols, maxCell, maxCell);
    const textures = this.textures;
    const isSpecial = (id: SymbolId): boolean => textures.isSpecial(id);

    // ----- main board
    const main = structure.main;
    const reelParams = Array.from({ length: main.reelCount }, (_, i) => main.reels[i] ?? main.reels[0]);
    const maxHeight = Math.max(...reelParams.map((p) => p.visibleRows * p.iconHeight));
    let x = 0;
    const mainLayouts: UnitLayout[] = reelParams.map((p, i) => {
      const h = p.visibleRows * p.iconHeight;
      const free = maxHeight - h;
      const y = main.align === 'top' ? 0 : main.align === 'bottom' ? free : main.align === 'center' ? free / 2 : p.offsetY;
      const layout = { index: i, column: i, row: 0, x, y, width: p.iconWidth, height: h };
      x += p.iconWidth + main.reelSpacing;
      return layout;
    });
    const mainWidth = x - main.reelSpacing;
    const minY = Math.min(0, ...mainLayouts.map((l) => l.y));
    const mainBoard = new BoardView('main', mainLayouts, mainWidth, Math.max(...mainLayouts.map((l) => l.y + l.height)) - minY, (index) =>
      this.events.emit('reel:selected', { index }),
    );
    let mainController: ReelsController | null = null;
    const mainUnits = mainLayouts.map((layout) =>
      this.createUnit(`M${layout.index}`, layout, reelParams[layout.index], mainBoard, 'main', reelParams.length, () =>
        layout.index > 0 && (mainController?.usesIntroChain() ?? false),
      ),
    );
    mainController = new ReelsController(mainUnits, mainBoard, this.events, () => this.config.timing, () => this.config.stretch, isSpecial);
    this.main = { controller: mainController, units: mainUnits };

    // ----- small-reel boards
    const small = structure.small;
    const cell = small.cell;
    const boardW = small.columns * cell.iconWidth + (small.columns - 1) * small.cellSpacing;
    const boardH = small.rows * cell.iconHeight + (small.rows - 1) * small.cellSpacing;
    this.boards = [];
    for (let b = 0; b < small.boards; b++) {
      const layouts: UnitLayout[] = [];
      for (let c = 0; c < small.columns; c++) {
        for (let r = 0; r < small.rows; r++) {
          layouts.push({
            index: layouts.length,
            column: c,
            row: r,
            x: c * (cell.iconWidth + small.cellSpacing),
            y: r * (cell.iconHeight + small.cellSpacing),
            width: cell.iconWidth,
            height: cell.iconHeight,
          });
        }
      }
      const board = new BoardView(`board${b}`, layouts, boardW, boardH, (unit) => this.toggleFixed(b, unit));
      board.root.x = b * (boardW + small.boardSpacing);
      const units = layouts.map((layout) =>
        this.createUnit(`B${b}:${layout.index}`, layout, cell, board, 'small', layouts.length, () => false),
      );
      const controller = new SmallReelsController(`board${b}`, units, board, this.events, () => this.config.small, isSpecial);
      this.boards.push({ controller, units });
    }

    for (const set of this.allSets()) this.root.addChild(set.controller.board.root);
    runInAction(() => this.active.setControllers(mainController, this.boards.map((b) => b.controller as SmallReelsController)));
    this.rebuildCaches();
    this.applyTimeScale();
    this.applyDebug();
    this.applyVisibility();
    // New boards start without an outline; keep the one the UI asked for.
    if (this.highlightKey) this.drawHighlight(JSON.parse(this.highlightKey) as HighlightTarget);
    this.events.emit('engine:built', { units: mainUnits.length, boards: this.boards.length });
  }

  private createUnit(
    label: string,
    layout: UnitLayout,
    params: ReelParams,
    board: BoardView,
    kind: 'main' | 'small',
    count: number,
    startsByChain: () => boolean,
  ): ReelUnit {
    const textures = this.textures;
    if (!textures) throw new Error('Textures are not ready');
    const initial = this.provider.nextColumn(params.visibleRows);
    const store = new ReelStore(layout.index, initial);
    const view = new ReelView(layout.index, params, textures, () => this.provider.nextFiller(), initial);
    view.setOrigin(layout.x, layout.y);
    board.reelsLayer.addChild(view.window);

    const twinView = new UpperLayerReelView(
      layout.index,
      view.iconContainers.map((c) => ({ x: c.x, y: c.y })),
      { width: params.iconWidth, height: params.visibleRows * params.iconHeight },
      stripGeometry(params).startY,
    );
    twinView.setOrigin(layout.x, layout.y);
    board.upperLayer.addChild(twinView.window);
    const upper = new UpperLayerReelController(twinView);
    // Geometry is fixed for the life of the unit; timing fields are read from the live config.
    const paramsOf = (): ReelParams =>
      kind === 'main' ? (this.config.structure.main.reels[layout.index] ?? this.config.structure.main.reels[0]) : this.config.structure.small.cell;

    const controller = new ReelController(store, view, {
      bus: this.events,
      timing: () => this.config.timing,
      upperLayer: () => this.config.upperLayer,
      animation: () => this.cacheFor(label, paramsOf(), layout.index, count, kind),
      params: paramsOf,
      upper,
      startsByChain,
      cull: () => this.config.debug.cullOffscreen,
      label,
    });
    view.cullOffscreen(this.config.debug.cullOffscreen);
    return { layout, store, view, controller, upper };
  }

  private cacheFor(label: string, params: ReelParams, index: number, count: number, kind: 'main' | 'small'): AnimationParamsCache {
    let cache = this.caches.get(label);
    if (!cache) {
      const t = this.config.timing;
      cache = buildAnimationParamsCache({
        reel: params,
        reelIndex: index,
        reelCount: count,
        kind,
        factors: kind === 'small' ? t.smallSpeedFactors : t.speedFactors,
        curves: t.curves,
        intro: t.intro,
        registry: this.curves,
      });
      this.caches.set(label, cache);
    }
    return cache;
  }

  /** Timing changed: drop cached params; they are rebuilt lazily (curves re-registered). */
  private rebuildCaches(): void {
    this.caches.clear();
    for (const set of this.allSets()) {
      for (const unit of set.units) {
        const kind = set === this.main ? 'main' : 'small';
        this.cacheFor(unit.controller.label, unit.controller.reelParams, unit.layout.index, set.units.length, kind);
      }
    }
  }

  private teardown(): void {
    this.scheduler.cancel(this.responseTimer);
    this.responseTimer = null;
    for (const set of this.allSets()) set.controller.dispose();
    this.main = null;
    this.boards = [];
    this.caches.clear();
    runInAction(() => this.active.clear());
    this.textures?.destroy();
    this.textures = null;
  }

  private allSets(): BuiltSet[] {
    return [...(this.main ? [this.main] : []), ...this.boards];
  }

  /** Speed type changed: spinning sets switch now (turbo may stop every ready reel at once). */
  private applyLiveSpeed(): void {
    const speed = this.config.timing.speedType;
    runInAction(() => {
      for (const set of this.active.spinningSets) {
        set.store.setSpinGameSpeedType(speed);
        for (const unit of set.units) unit.store.setSpinGameSpeedType(speed);
      }
    });
  }

  /** Delay or manual mode changed while a response is pending: re-plan the pending response. */
  private rescheduleResponse(): void {
    if (!this.awaitingResponse) return;
    this.scheduler.cancel(this.responseTimer);
    this.responseTimer = null;
    const r = this.config.response;
    if (r.manual) return;
    const elapsed = ((performance.now() - this.spinStartedAt) / 1000) * this.config.timing.timeScale;
    this.responseTimer = this.scheduler.delay(Math.max(0, r.delayMs / 1000 - elapsed), () => {
      this.responseTimer = null;
      this.deliverResponse();
    });
  }

  private applyTimeScale(): void {
    const scale = this.config.timing.timeScale;
    this.scheduler.setTimeScale(scale);
    for (const set of this.allSets()) {
      set.controller.board.scheduler.setTimeScale(scale);
      for (const unit of set.units) {
        unit.view.scheduler.setTimeScale(scale);
        unit.upper?.view.scheduler.setTimeScale(scale);
      }
    }
  }

  private applyDebug(): void {
    const d = this.config.debug;
    for (const set of this.allSets()) {
      for (const unit of set.units) {
        unit.view.setDebug(d.showStrip);
        unit.upper?.view.setDebug(d.showUpperTwins);
        if (!unit.store.rotating) unit.view.cullOffscreen(d.cullOffscreen && !d.showStrip);
      }
    }
  }

  private applyVisibility(): void {
    const showMain = this.config.activeSet === 'main';
    if (this.main) this.main.controller.board.root.visible = showMain;
    for (const b of this.boards) b.controller.board.root.visible = !showMain;
    this.fit();
  }

  /** Fit algorithm: uniform scale of the visible boards into the viewport, centered. */
  private fit(margin = 28): void {
    const visible = this.allSets().map((s) => s.controller.board).filter((b) => b.root.visible);
    if (visible.length === 0) return;
    const minX = Math.min(...visible.map((b) => b.root.x)) - 14;
    const maxX = Math.max(...visible.map((b) => b.root.x + b.width)) + 14;
    const minY = -14;
    const maxY = Math.max(...visible.map((b) => b.height)) + 14;
    const w = maxX - minX;
    const h = maxY - minY;
    const scale = Math.max(0.1, Math.min((this.viewport.width - margin * 2) / w, (this.viewport.height - margin * 2) / h, 1.5));
    this.root.scale.set(scale);
    this.root.position.set((this.viewport.width - w * scale) / 2 - minX * scale, (this.viewport.height - h * scale) / 2 - minY * scale);
  }

  private checkSpinComplete(): void {
    const sets = this.active.spinningSets;
    if (sets.length === 0 || sets.some((s) => s.isRotating)) return;
    const grids: Record<string, SymbolId[][]> = {};
    for (const s of sets) grids[s.name] = s.grid();
    runInAction(() => (this.active.spinningSets = []));
    this.events.emit('spin:complete', { spinId: this.spinId, grids, durationMs: performance.now() - this.spinStartedAt });
  }

  private createProvider(): ResultProvider {
    const factory = this.options.resultProvider;
    return factory ? factory(this.config, this.symbols) : new SeededResultProvider(this.symbols, this.config.response);
  }
}

function countDisplayObjects(node: Container): number {
  let count = 1;
  for (const child of node.children) count += countDisplayObjects(child as Container);
  return count;
}

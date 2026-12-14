import { reaction, runInAction, type IReactionDisposer } from 'mobx';
import type { AnimationParamsCache, StopParams } from '../animation/AnimationParamsCache';
import type { ReelParams, SymbolId, TimingConfig, UpperLayerConfig } from '../config/types';
import type { EventBus } from '../core/EventBus';
import type { EngineEvents, MvcLayer } from '../events';
import type { UpperLayerReelController } from '../upperLayer/UpperLayerReel';
import type { ReelStore } from './ReelStore';
import type { ReelView } from './ReelView';

export interface ReelControllerDeps {
  readonly bus: EventBus<EngineEvents>;
  readonly timing: () => TimingConfig;
  readonly upperLayer: () => UpperLayerConfig;
  readonly animation: () => AnimationParamsCache;
  readonly upper: UpperLayerReelController | null;
  /** Main reels start one after another through the intro chain; cells start together. */
  readonly startsByChain: () => boolean;
  readonly cull: () => boolean;
  readonly label: string;
  /** Live params of this reel (timing fields may change while it spins). */
  readonly params: () => ReelParams;
}

/**
 * Controller of one reel. Commands from the reels controller mutate store flags; reactions on
 * those flags drive the view. The upper-layer twin receives every movement command in the
 * same call, which keeps both strips frame-locked.
 */
export class ReelController {
  private readonly disposers: IReactionDisposer[] = [];
  /** Turbo / force stop requested; served on the next loop boundary. */
  private stopPending = false;
  /** startSpin ran for the current rotation (false while waiting for the intro chain). */
  private spinStarted = false;
  private stretchedThisSpin = false;
  private rowCaptured: boolean[] = [];
  /** Largest |reel.y − twin.y| seen on any frame of the last stop; frame-locked twins keep it at 0. */
  maxStopDriftPx = 0;

  constructor(
    readonly store: ReelStore,
    readonly view: ReelView,
    private readonly deps: ReelControllerDeps,
  ) {
    this.disposers.push(
      reaction(
        () => store.rotating,
        (rotating) => {
          if (rotating && !this.deps.startsByChain()) this.startSpin();
        },
      ),
      reaction(
        () => [store.isForceStop, store.canTurboStop] as const,
        ([isForceStop, canTurboStop]) => {
          if (isForceStop && canTurboStop) this.requestStop(true);
        },
      ),
      reaction(
        () => store.phase,
        (to, from) => {
          this.deps.bus.emit('reel:phase', { reel: deps.label, from, to });
        },
      ),
    );
  }

  get reelParams(): ReelParams {
    return this.deps.params();
  }

  /** Applies new loop timing to a reel that is looping right now, keeping its phase. */
  retimeLoop(): void {
    const s = this.store;
    if (!s.inLoopAnimation || s.stopCalled) return;
    const duration = this.params.loop.duration;
    const progress = this.view.retimeLoop(duration);
    if (progress !== null) this.deps.upper?.view.retimeLoop(duration, progress);
  }

  get label(): string {
    return this.deps.label;
  }

  private get speed() {
    return this.store.spinGameSpeedType;
  }

  private get params() {
    return this.deps.animation()[this.speed];
  }

  // ---------------------------------------------------------------- spin

  startSpin(): void {
    this.spinStarted = true;
    runInAction(() => this.store.resetOnStartSpin());
    this.stretchedThisSpin = false;
    this.stopPending = false;
    // At rest only the visible block is on screen: rewrite the hidden blocks now, before anything moves.
    this.view.prepareSpin();
    const intro = this.params.intro;
    if (intro.duration > 0) {
      this.trace('ReelController', 'ReelView', 'playIntroMove');
      this.deps.upper?.view.playIntroMove(intro);
      this.view.playIntroMove(intro, () => {
        runInAction(() => this.store.setIntroComplete(true));
        this.loop();
      });
    } else {
      runInAction(() => this.store.setIntroComplete(true));
      this.loop();
    }
  }

  private loop(): void {
    const upper = this.deps.upper;
    if (upper) {
      upper.releaseStale((icon) => this.isLayerChanging(icon.iconNumber));
      upper.releaseAllToReel();
    }
    this.trace('ReelController', 'ReelView', 'playLoop');
    this.view.playLoop(
      this.params.loop,
      () => this.onLoopRepeat(),
      () => runInAction(() => this.store.setInLoopAnimation(true)),
    );
    // The twin starts from the reel's own y, so both loops wrap on the same frame.
    upper?.view.playLoop(this.params.loop, this.view.stripY);
  }

  private onLoopRepeat(): void {
    const s = this.store;
    runInAction(() => s.countLoopRepeat());
    this.deps.bus.emit('reel:repeat', { reel: this.deps.label });
    if (this.stopPending && s.responseReady) {
      this.stopNow(true);
      return;
    }
    if (s.canStop && s.responseReady) {
      if (s.stretchLoopsLeft > 0) {
        this.stretchedThisSpin = true;
        runInAction(() => s.consumeStretchLoop());
        this.view.updateLoopSymbols();
        return;
      }
      this.stopNow(false);
      return;
    }
    if (!s.stopCalled) this.view.updateLoopSymbols();
    if (s.firstLoop) runInAction(() => s.setFirstLoop(false));
  }

  // ---------------------------------------------------------------- stop

  /**
   * Turbo / force request. A stop always begins on a loop boundary, where every block except the
   * copy buffer is outside the window, so the request is remembered and served by the next
   * `onLoopRepeat` (at most one loop iteration later). If the reel is already stopping, the
   * running stop is sped up instead of restarted, so nothing jumps back.
   */
  requestStop(isForceStop: boolean): void {
    const s = this.store;
    if (s.stopCalled) {
      if (!isForceStop || this.view.progress > 0.8) return;
      const factor = Math.max(1, this.params.stop.duration / this.params.stopTurbo.duration);
      this.view.speedUpStop(factor);
      this.deps.upper?.view.speedUpStop(factor);
      this.trace('ReelController', 'ReelView', 'speed up running stop (force)');
      return;
    }
    this.stopPending = true;
  }

  private stopNow(isForceStop: boolean): void {
    const s = this.store;
    if (s.stopCalled) return;
    const data = s.responseData;
    if (!data) return;
    this.stopPending = false;
    const isTurbo = this.speed === 'turbo' || isForceStop;
    const params: StopParams = isTurbo ? this.params.stopTurbo : this.stretchedThisSpin ? this.params.stopStretch : this.params.stop;
    runInAction(() => s.setStopCalled(true));
    this.rowCaptured = [];
    this.maxStopDriftPx = 0;
    // Measured on the ticker, i.e. after every tween of this frame has rendered: what the player sees.
    const upperForDrift = this.deps.upper;
    const driftProbe = upperForDrift
      ? this.view.scheduler.ticker(() => {
          this.maxStopDriftPx = Math.max(this.maxStopDriftPx, Math.abs(this.view.stripY - upperForDrift.view.stripY));
        })
      : null;
    this.trace('ReelController', 'ReelView', isForceStop ? 'playStop (force)' : isTurbo ? 'playStop (turbo)' : 'playStop');
    this.view.playStop({
      params,
      data,
      dropOnLand: this.deps.timing().dropOnLand,
      onStart: () =>
        runInAction(() => {
          s.setInStopAnimation(true);
          s.setInLoopAnimation(false);
        }),
      onProgress: (p) => this.onStopProgress(p),
      onComplete: () => {
        driftProbe?.kill();
        const symbols = this.view.visibleSymbols();
        this.deps.bus.emit('reel:landed', { reel: this.deps.label, symbols });
        runInAction(() => {
          s.setSymbols(symbols);
          s.setStopComplete(true);
        });
      },
    });
    // The stop starts on the boundary where the reel just wrapped; the twin starts from that exact y.
    this.deps.upper?.view.playStop(params, this.view.stripY);
  }

  /**
   * Upper layer: every visible row has its own progress threshold. When a row crosses it and the
   * landing symbol is layer-changing, the icon moves to the twin slot with the same index.
   */
  private onStopProgress(progress: number): void {
    const upper = this.deps.upper;
    if (!upper || !this.deps.upperLayer().enabled) return;
    const thresholds = this.deps.params().layerThresholds;
    const V = this.view.visibleRows;
    for (let row = 0; row < V; row++) {
      if (this.rowCaptured[row]) continue;
      const threshold = thresholds[row] ?? thresholds[thresholds.length - 1] ?? 0.8;
      if (progress < threshold) continue;
      this.rowCaptured[row] = true;
      const slot = V + row;
      const icon = this.view.icons[slot];
      const special = this.isLayerChanging(icon.iconNumber);
      if (special && !upper.store.hasIcon(icon)) {
        runInAction(() => upper.captureIconFromReel(slot, icon));
        this.trace('ReelController', 'UpperLayer', `capture row ${row} @${progress.toFixed(2)}`);
        this.deps.bus.emit('icon:captured', { reel: this.deps.label, row, symbol: icon.iconNumber, progress });
      }
    }
  }

  // ---------------------------------------------------------------- commands from the reels controller

  initFromResponse(data: SymbolId[]): void {
    runInAction(() => this.store.initFromResponse(data));
  }

  /** Starts a reel that is rotating but still waits for the intro chain. */
  startIfPending(): void {
    if (this.store.rotating && !this.spinStarted) this.startSpin();
  }

  /** After every reel of the set has stopped. */
  finishSpin(): void {
    this.spinStarted = false;
    runInAction(() => this.store.resetWhenReelStop());
    const culled = this.view.cullOffscreen(this.deps.cull());
    this.deps.bus.emit('reel:culled', { reel: this.deps.label, culled });
  }

  reset(symbols: SymbolId[]): void {
    this.spinStarted = false;
    this.view.reset(symbols);
    if (this.deps.upper) {
      runInAction(() => this.deps.upper?.releaseAllToReel());
      this.deps.upper.view.snapTo(this.view.stripY);
    }
    runInAction(() => {
      this.store.initialReset();
      this.store.setSymbols(symbols);
    });
    this.view.cullOffscreen(this.deps.cull());
  }

  dispose(): void {
    for (const d of this.disposers) d();
    this.disposers.length = 0;
    this.view.scheduler.killAll();
    this.deps.upper?.view.scheduler.killAll();
  }

  private isLayerChanging(id: SymbolId): boolean {
    return this.deps.upperLayer().layerChangingSymbols.includes(id);
  }

  private trace(from: MvcLayer, to: MvcLayer, action: string): void {
    this.deps.bus.emit('trace', { from, to, action, reel: this.deps.label });
  }
}

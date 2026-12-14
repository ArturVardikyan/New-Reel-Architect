import { reaction, runInAction, type IReactionDisposer } from 'mobx';
import type { SpeedType, SymbolId } from '../config/types';
import type { EventBus } from '../core/EventBus';
import type { EngineEvents, MvcLayer } from '../events';
import type { ReelController } from '../reel/ReelController';
import type { ReelStore } from '../reel/ReelStore';
import type { ReelView } from '../reel/ReelView';
import type { UpperLayerReelController } from '../upperLayer/UpperLayerReel';
import type { BoardView, UnitLayout } from './BoardView';
import { ReelsStore } from './ReelsStore';

export interface ReelUnit {
  readonly layout: UnitLayout;
  readonly store: ReelStore;
  readonly view: ReelView;
  readonly controller: ReelController;
  readonly upper: UpperLayerReelController | null;
}

/**
 * Shared orchestration of a reel set. Everything is expressed as reactions on reel-store flags:
 *
 *  - domino:      reel[i].inStopAnimation  →  next participant.canStop
 *  - global stop: every participant inLoopAnimation  →  canStopGlobal
 *  - turbo:       every participant canTurboStop (in turbo)  →  all stop together
 *  - force:       set.isForceStop  →  every participant.isForceStop
 *  - end:         every participant stopComplete  →  set stopped
 *
 * Subclasses decide which units take part in a spin and what happens around start / stop.
 */
export abstract class BaseReelsController {
  readonly store: ReelsStore;
  protected readonly disposers: IReactionDisposer[] = [];
  protected abstract readonly layer: MvcLayer;

  constructor(
    readonly name: string,
    readonly units: readonly ReelUnit[],
    readonly board: BoardView,
    protected readonly bus: EventBus<EngineEvents>,
  ) {
    this.store = new ReelsStore(name);
  }

  /** Called by subclasses once their own fields are initialised. */
  protected setupReactions(): void {
    this.units.forEach((unit, i) => {
      this.disposers.push(
        reaction(
          () => unit.store.inStopAnimation,
          (inStop) => {
            if (!inStop) return;
            const next = this.nextParticipant(i);
            if (!next) return;
            runInAction(() => next.store.setCanStop(true));
            this.trace(this.layer, 'ReelStore', `domino → canStop ${next.controller.label}`);
          },
        ),
        reaction(
          () => unit.store.stretching,
          (on) => {
            this.board.setStretchGlow(i, on);
            this.bus.emit(on ? 'stretch:start' : 'stretch:end', { reel: unit.controller.label });
          },
        ),
        reaction(
          () => unit.store.isFixed,
          (fixed) => this.board.setFixedMarker(i, fixed),
        ),
      );
    });

    this.disposers.push(
      reaction(
        () => this.participantStores().length > 0 && this.participantStores().every((s) => s.inLoopAnimation),
        (allLooping) => {
          if (allLooping) runInAction(() => this.store.setCanStopGlobal(true));
        },
      ),
      reaction(
        () => {
          const stores = this.participantStores();
          return stores.length > 0 && this.store.spinGameSpeedType === 'turbo' && stores.every((s) => s.canTurboStop);
        },
        (allReady) => {
          if (!allReady) return;
          this.trace(this.layer, 'ReelController', 'turbo: stop all together');
          for (const unit of this.participantUnits()) unit.controller.requestStop(true);
        },
      ),
      reaction(
        () => this.store.isForceStop,
        (force) => {
          if (!force) return;
          runInAction(() => {
            for (const unit of this.participantUnits()) unit.store.setIsForceStop(true);
          });
        },
      ),
      reaction(
        () => this.store.isReelsRotating && this.participantStores().length > 0 && this.participantStores().every((s) => s.stopComplete),
        (allStopped) => {
          if (allStopped) this.onAllStopped();
        },
      ),
    );
  }

  get isRotating(): boolean {
    return this.store.isReelsRotating;
  }

  // ---------------------------------------------------------------- commands

  spinAll(speed: SpeedType): boolean {
    if (this.store.isReelsRotating) return false;
    const participants = this.units.filter((u) => !u.store.isFixed).map((u) => u.layout.index);
    if (participants.length === 0) return false;
    // One action: the set starts rotating in the same batch in which every participant drops its
    // stopComplete from the previous spin. Otherwise reels still waiting for the intro chain would
    // make "every participant stopComplete" true for a moment and end the spin instantly.
    runInAction(() => {
      this.store.resetForStartSpin(participants);
      this.store.setSpinGameSpeedType(speed);
      for (const u of this.units) u.store.setSpinGameSpeedType(speed);
      for (const i of participants) this.units[i].store.resetOnStartSpin();
    });
    this.beforeSpin();
    this.trace('ActiveReelsStore', this.layer, 'spinAll');
    runInAction(() => {
      for (const unit of this.participantUnits()) unit.store.setRotating(true);
    });
    return true;
  }

  /** Delivers the response to every participant and unlocks the first one. */
  stopAll(results: ReadonlyMap<number, SymbolId[]>): void {
    if (!this.store.isReelsRotating || this.store.responseDelivered) return;
    runInAction(() => this.store.setResponseDelivered(true));
    for (const unit of this.participantUnits()) {
      const data = results.get(unit.layout.index);
      if (data) unit.controller.initFromResponse(data);
    }
    this.planBeforeStop(results);
    const first = this.participantUnits()[0];
    if (first) runInAction(() => first.store.setCanStop(true));
    this.trace('ActiveReelsStore', this.layer, 'stopAll(response)');
  }

  forceStop(): void {
    if (!this.store.isReelsRotating) return;
    runInAction(() => this.store.setIsForceStop(true));
    this.trace('ActiveReelsStore', this.layer, 'isForceStop');
  }

  reset(symbolsFor: (unit: ReelUnit) => SymbolId[]): void {
    this.board.clearOverlays();
    for (const unit of this.units) unit.controller.reset(symbolsFor(unit));
    runInAction(() => this.store.hardReset());
  }

  grid(): SymbolId[][] {
    return this.units.map((u) => [...u.store.symbols]);
  }

  dispose(): void {
    for (const d of this.disposers) d();
    this.disposers.length = 0;
    for (const unit of this.units) {
      unit.controller.dispose();
      unit.upper?.dispose();
      unit.view.destroy();
    }
    this.board.destroy();
  }

  // ---------------------------------------------------------------- hooks

  protected beforeSpin(): void {}

  protected planBeforeStop(_results: ReadonlyMap<number, SymbolId[]>): void {}

  protected afterAllStopped(): void {}

  // ---------------------------------------------------------------- helpers

  protected participantUnits(): ReelUnit[] {
    return this.store.participants.map((i) => this.units[i]);
  }

  protected participantStores(): ReelStore[] {
    return this.store.participants.map((i) => this.units[i].store);
  }

  protected nextParticipant(unitIndex: number): ReelUnit | null {
    const order = this.store.participants;
    const pos = order.indexOf(unitIndex);
    if (pos < 0) return null;
    for (let k = pos + 1; k < order.length; k++) {
      const unit = this.units[order[k]];
      if (!unit.store.isFixed && !unit.store.stopCalled) return unit;
    }
    return null;
  }

  private onAllStopped(): void {
    runInAction(() => this.store.resetAfterAllReelsStopComplete());
    for (const unit of this.participantUnits()) unit.controller.finishSpin();
    this.afterAllStopped();
    this.trace(this.layer, 'ActiveReelsStore', 'all reels stopped');
    this.bus.emit('set:stopped', { set: this.name });
  }

  protected trace(from: MvcLayer, to: MvcLayer, action: string): void {
    this.bus.emit('trace', { from, to, action, reel: this.name });
  }
}

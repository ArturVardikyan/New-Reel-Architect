import { makeAutoObservable, observable } from 'mobx';
import type { ActiveSet, SpeedType, SymbolId } from '../config/types';
import type { BaseReelsController } from './BaseReelsController';
import type { ReelsController } from './ReelsController';
import type { SmallReelsController } from './SmallReelsController';

/**
 * Single entry point for spin / stop / force commands. The client never talks to a reel set
 * directly: the store routes every command to the active set — the main board, or every
 * small-reel board that is not complete yet.
 */
export class ActiveReelsStore {
  activeSet: ActiveSet = 'main';
  reelsController: ReelsController | null = null;
  smallReelsControllers: SmallReelsController[] = [];
  /** Sets that received the current spin; completion is tracked against them. */
  spinningSets: BaseReelsController[] = [];

  constructor() {
    makeAutoObservable(
      this,
      { reelsController: observable.ref, smallReelsControllers: observable.ref, spinningSets: observable.ref },
      { autoBind: true },
    );
  }

  get activeControllers(): BaseReelsController[] {
    if (this.activeSet === 'boards') return this.smallReelsControllers.filter((board) => !board.isComplete);
    return this.reelsController ? [this.reelsController] : [];
  }

  get allControllers(): BaseReelsController[] {
    return [...(this.reelsController ? [this.reelsController] : []), ...this.smallReelsControllers];
  }

  get isRotating(): boolean {
    return this.allControllers.some((c) => c.isRotating);
  }

  setActiveSet(value: ActiveSet): void {
    this.activeSet = value;
  }

  setControllers(main: ReelsController, boards: SmallReelsController[]): void {
    this.reelsController = main;
    this.smallReelsControllers = boards;
    this.spinningSets = [];
  }

  setStartSpin(speed: SpeedType): boolean {
    if (this.isRotating) return false;
    const started = this.activeControllers.filter((c) => c.spinAll(speed));
    this.spinningSets = started;
    return started.length > 0;
  }

  setStopSpin(resultsFor: (set: BaseReelsController) => ReadonlyMap<number, SymbolId[]>): void {
    for (const set of this.spinningSets) set.stopAll(resultsFor(set));
  }

  setIsForceStop(): void {
    for (const set of this.spinningSets) set.forceStop();
  }

  clear(): void {
    this.reelsController = null;
    this.smallReelsControllers = [];
    this.spinningSets = [];
  }
}

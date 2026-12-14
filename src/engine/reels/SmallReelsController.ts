import { runInAction } from 'mobx';
import type { SmallBehaviourConfig, SymbolId } from '../config/types';
import type { EventBus } from '../core/EventBus';
import type { EngineEvents, MvcLayer } from '../events';
import { BaseReelsController, type ReelUnit } from './BaseReelsController';
import type { BoardView } from './BoardView';

/**
 * One board of small reels. Every cell is the same ReelController/ReelView pair with
 * `visibleRows: 1`. Fixed cells are excluded from the spin and skipped by the domino cascade;
 * a board whose cells are all fixed is complete and ignores spins.
 */
export class SmallReelsController extends BaseReelsController {
  protected readonly layer: MvcLayer = 'SmallReelsController';

  constructor(
    name: string,
    units: readonly ReelUnit[],
    board: BoardView,
    bus: EventBus<EngineEvents>,
    private readonly behaviour: () => SmallBehaviourConfig,
    private readonly isSpecial: (id: SymbolId) => boolean,
  ) {
    super(name, units, board, bus);
    this.setupReactions();
  }

  get isComplete(): boolean {
    return this.units.every((u) => u.store.isFixed);
  }

  toggleFixed(unitIndex: number): void {
    if (this.store.isReelsRotating) return;
    const unit = this.units[unitIndex];
    if (!unit) return;
    runInAction(() => unit.store.setIsFixed(!unit.store.isFixed));
    this.bus.emit('cell:fixed', { reel: unit.controller.label, fixed: unit.store.isFixed });
  }

  releaseAll(): void {
    runInAction(() => {
      for (const u of this.units) u.store.setIsFixed(false);
    });
  }

  protected override afterAllStopped(): void {
    if (!this.behaviour().fixOnSpecial) return;
    for (const unit of this.participantUnits()) {
      if (unit.store.symbols.some((id) => this.isSpecial(id))) {
        runInAction(() => unit.store.setIsFixed(true));
        this.bus.emit('cell:fixed', { reel: unit.controller.label, fixed: true });
      }
    }
  }
}

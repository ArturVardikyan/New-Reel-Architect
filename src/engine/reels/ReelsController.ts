import { reaction, runInAction } from 'mobx';
import type { StretchConfig, SymbolId, TimingConfig } from '../config/types';
import type { EventBus } from '../core/EventBus';
import type { EngineEvents, MvcLayer } from '../events';
import { BaseReelsController, type ReelUnit } from './BaseReelsController';
import type { BoardView } from './BoardView';

/**
 * Main board. Adds two behaviours on top of the shared set logic:
 *  - intro chain: when intros are on (not turbo), reel i+1 starts when reel i finishes its intro;
 *  - stretch: reels after enough special symbols get extra loop repeats before they may stop.
 */
export class ReelsController extends BaseReelsController {
  protected readonly layer: MvcLayer = 'ReelsController';

  constructor(
    units: readonly ReelUnit[],
    board: BoardView,
    bus: EventBus<EngineEvents>,
    private readonly timing: () => TimingConfig,
    private readonly stretch: () => StretchConfig,
    private readonly isSpecial: (id: SymbolId) => boolean,
  ) {
    super('main', units, board, bus);
    this.setupReactions();
    units.forEach((unit, i) => {
      this.disposers.push(
        reaction(
          () => unit.store.introComplete,
          (introComplete) => {
            if (!introComplete || !this.usesIntroChain()) return;
            const next = this.units[i + 1];
            if (next && next.store.rotating) {
              this.trace('ReelsController', 'ReelController', `intro chain → start ${next.controller.label}`);
              next.controller.startSpin();
            }
          },
        ),
      );
    });
  }

  /** Reel 0 always starts itself; the others wait for the chain while intros are on. */
  usesIntroChain(): boolean {
    const t = this.timing();
    return t.intro.enabled && t.intro.duration > 0 && this.store.spinGameSpeedType !== 'turbo';
  }

  /** Live config change (turbo / intro off) mid-chain: reels still waiting for the chain start now. */
  resumePendingStarts(): void {
    if (!this.store.isReelsRotating || this.usesIntroChain()) return;
    for (const unit of this.participantUnits()) unit.controller.startIfPending();
  }

  protected override planBeforeStop(results: ReadonlyMap<number, SymbolId[]>): void {
    const cfg = this.stretch();
    if (!cfg.enabled || this.store.spinGameSpeedType === 'turbo') return;
    let specials = 0;
    runInAction(() => {
      for (const unit of this.participantUnits()) {
        if (specials >= cfg.triggerCount) unit.store.setStretchLoops(cfg.loops);
        specials += (results.get(unit.layout.index) ?? []).filter((id) => this.isSpecial(id)).length;
      }
    });
  }
}

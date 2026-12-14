import type { SymbolId, SymbolShapeDef } from '../config/types';
import { SeededRandom } from '../core/SeededRandom';

export interface ResultSettings {
  readonly seed: number;
  readonly specialBoost: number;
}

/**
 * Source of stop results. The engine only knows this interface, so a deterministic
 * RNG, a scripted sequence or any external source can be plugged in without touching
 * reel code. There is intentionally no notion of bets, wins or payouts.
 */
export interface ResultProvider {
  /** Visible symbols for one reel, top row first. */
  nextColumn(rows: number): SymbolId[];
  /** Symbol used to fill the strip while spinning. */
  nextFiller(): SymbolId;
}

export class SeededResultProvider implements ResultProvider {
  private readonly resultRng: SeededRandom;
  /** Fillers use their own stream so visual noise never shifts the result sequence. */
  private readonly fillerRng: SeededRandom;

  constructor(
    private readonly symbols: readonly SymbolShapeDef[],
    private readonly config: ResultSettings,
  ) {
    this.resultRng = new SeededRandom(config.seed);
    this.fillerRng = new SeededRandom(config.seed ^ 0x9e3779b9);
  }

  nextColumn(rows: number): SymbolId[] {
    const column: SymbolId[] = [];
    for (let row = 0; row < rows; row++) {
      column.push(this.resultRng.pickWeighted(this.symbols, (s) => this.weightOf(s)).id);
    }
    return column;
  }

  nextFiller(): SymbolId {
    return this.fillerRng.pickWeighted(this.symbols, (s) => s.weight).id;
  }

  private weightOf(symbol: SymbolShapeDef): number {
    return symbol.special ? symbol.weight * this.config.specialBoost : symbol.weight;
  }
}

import type { ReelEngineConfig, ReelParams, StructureConfig } from './types';

/**
 * How a config change reaches the running engine:
 *  - `rebuild`: geometry of the object graph (reel count, rows, blocks, sizes, boards, symbol set).
 *  - `live`:    everything else, applied immediately, including to reels that are spinning right now.
 */
export type ApplyMode = 'live' | 'rebuild';

const geometryOf = (r: ReelParams) => ({
  visibleRows: r.visibleRows,
  blocks: r.blocks,
  iconWidth: r.iconWidth,
  iconHeight: r.iconHeight,
  offsetY: r.offsetY,
});

/** Only the fields that change the display tree; timing fields inside ReelParams are excluded. */
export function geometryKey(s: StructureConfig): string {
  return JSON.stringify({
    reelCount: s.main.reelCount,
    reels: s.main.reels.slice(0, s.main.reelCount).map(geometryOf),
    reelSpacing: s.main.reelSpacing,
    align: s.main.align,
    boards: s.small.boards,
    columns: s.small.columns,
    rows: s.small.rows,
    cell: geometryOf(s.small.cell),
    cellSpacing: s.small.cellSpacing,
    boardSpacing: s.small.boardSpacing,
    symbolCount: s.symbolCount,
  });
}

/** Per-reel timing that lives inside ReelParams (speedDuration, upper-layer thresholds). */
export function reelTimingKey(s: StructureConfig): string {
  const timingOf = (r: ReelParams) => ({ speedDuration: r.speedDuration, layerThresholds: r.layerThresholds });
  return JSON.stringify({ reels: s.main.reels.map(timingOf), cell: timingOf(s.small.cell) });
}

export function applyModeOf(prev: ReelEngineConfig, next: ReelEngineConfig): ApplyMode {
  return geometryKey(prev.structure) === geometryKey(next.structure) ? 'live' : 'rebuild';
}

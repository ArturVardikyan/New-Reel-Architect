import type { ReelEngineConfig, ReelParams, SymbolShapeDef } from './types';

export const MAX_REELS = 7;
export const MAX_ROWS = 6;
export const MIN_BLOCKS = 3;
export const MAX_BLOCKS = 6;
export const MAX_SYMBOLS = 12;
export const MAX_BOARDS = 4;

/**
 * Classic fruit-machine symbol set, drawn procedurally at runtime (no image assets).
 * The first `symbolCount` entries are used; the gold star is the special symbol.
 */
export const SYMBOL_LIBRARY: readonly SymbolShapeDef[] = [
  { id: 0, name: 'Cherry', glyph: '🍒', art: 'cherry', colorA: 0xd7192d, weight: 10, special: false },
  { id: 1, name: 'Lemon', glyph: '🍋', art: 'lemon', colorA: 0xf7d21e, weight: 10, special: false },
  { id: 2, name: 'Orange', glyph: '🍊', art: 'orange', colorA: 0xf7881e, weight: 9, special: false },
  { id: 3, name: 'Plum', glyph: '🫐', art: 'plum', colorA: 0x7b2d8e, weight: 9, special: false },
  { id: 4, name: 'Grapes', glyph: '🍇', art: 'grapes', colorA: 0x8e44ad, weight: 8, special: false },
  { id: 5, name: 'Watermelon', glyph: '🍉', art: 'watermelon', colorA: 0x2e9e44, weight: 8, special: false },
  { id: 6, name: 'Star', glyph: '⭐', art: 'star', colorA: 0xffc928, weight: 3, special: true },
  { id: 7, name: 'Bell', glyph: '🔔', art: 'bell', colorA: 0xf2b417, weight: 7, special: false },
  { id: 8, name: 'Seven', glyph: '7️⃣', art: 'seven', colorA: 0xe0182d, weight: 5, special: false },
  { id: 9, name: 'BAR', glyph: '▬', art: 'bar', colorA: 0x2b2b33, weight: 6, special: false },
  { id: 10, name: 'Strawberry', glyph: '🍓', art: 'strawberry', colorA: 0xe8283f, weight: 7, special: false },
  { id: 11, name: 'Diamond', glyph: '💎', art: 'diamond', colorA: 0x52c8f5, weight: 4, special: false },
];

export const SPECIAL_SYMBOL_ID = 6;

export const DEFAULT_REEL: ReelParams = {
  visibleRows: 3,
  blocks: 3,
  iconWidth: 120,
  iconHeight: 120,
  offsetY: 0,
  speedDuration: 0.45,
  layerThresholds: [0.8, 0.6, 0.4, 0.35, 0.3, 0.25],
};

export const DEFAULT_CONFIG: ReelEngineConfig = {
  activeSet: 'main',
  structure: {
    main: {
      reelCount: 5,
      reels: Array.from({ length: 7 }, () => DEFAULT_REEL),
      reelSpacing: 8,
      align: 'center',
    },
    small: {
      boards: 1,
      columns: 5,
      rows: 3,
      cell: { ...DEFAULT_REEL, visibleRows: 1, blocks: 3, iconWidth: 104, iconHeight: 104, speedDuration: 0.3, layerThresholds: [0.8] },
      cellSpacing: 6,
      boardSpacing: 40,
    },
    symbolCount: 8,
  },
  timing: {
    speedType: 'standard',
    speedFactors: {
      standard: { loopDivisor: 1.5, stopFactor: 0.9 },
      fast: { loopDivisor: 2, stopFactor: 0.8 },
      turbo: { loopDivisor: 2.4, stopFactor: 0.6 },
    },
    smallSpeedFactors: {
      standard: { loopDivisor: 1.5, stopFactor: 1 },
      fast: { loopDivisor: 2, stopFactor: 0.9 },
      turbo: { loopDivisor: 2.4, stopFactor: 0.7 },
    },
    intro: { enabled: true, duration: 0.12, distance: 0.25 },
    curves: {
      byKey: {
        standard: { landTime: 0.42, overshoot: 0.1, peakTime: 0.62, entrySlope: 2.2 },
        fast: { landTime: 0.38, overshoot: 0.08, peakTime: 0.56, entrySlope: 2.4 },
        turbo: { landTime: 0.46, overshoot: 0.12, peakTime: 0.62, entrySlope: 2.5 },
        small: { landTime: 0.42, overshoot: 0.1, peakTime: 0.6, entrySlope: 2.2 },
        stretch: { landTime: 0.5, overshoot: 0.14, peakTime: 0.7, entrySlope: 1.8 },
      },
      matchLoopSpeed: true,
      overshootDecayByReel: 0,
    },
    timeScale: 1,
    dropOnLand: true,
  },
  response: { delayMs: 450, manual: false, seed: 20261119, specialBoost: 1 },
  upperLayer: { enabled: true, layerChangingSymbols: [SPECIAL_SYMBOL_ID] },
  stretch: { enabled: true, triggerCount: 2, loops: 4 },
  small: { fixOnSpecial: true },
  debug: { showStrip: false, showUpperTwins: false, cullOffscreen: true },
};

export const iconsInReel = (params: ReelParams): number => params.blocks * params.visibleRows;

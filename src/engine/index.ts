export { ReelEngine, type EngineDiagnostics, type HighlightTarget, type ReelEngineOptions, type UnitSnapshot } from './ReelEngine';
export {
  DEFAULT_CONFIG,
  DEFAULT_REEL,
  SYMBOL_LIBRARY,
  SPECIAL_SYMBOL_ID,
  MAX_REELS,
  MAX_ROWS,
  MIN_BLOCKS,
  MAX_BLOCKS,
  MAX_SYMBOLS,
  MAX_BOARDS,
  iconsInReel,
} from './config/defaults';
export { mergeConfig } from './config/mergeConfig';
export type * from './config/types';
export type { EngineEvents, TraceMessage, MvcLayer } from './events';
export { REEL_FLAGS, type ReelFlag, type ReelPhase } from './reel/ReelStore';
export { SeededResultProvider, type ResultProvider } from './result/ResultProvider';
export { EventBus } from './core/EventBus';
export { buildStopCurvePath, stopCurveEase } from './animation/StopCurve';
export { SPEED_TYPES, type AnimationParamsCache, type ReelAnimationParams } from './animation/AnimationParamsCache';
export { StressRunner, type StressScenario, type StressReport } from './testing/StressRunner';
export { geometryKey, reelTimingKey, applyModeOf, type ApplyMode } from './config/classify';
export { SymbolTextureFactory, type SymbolTextureSource } from './symbols/SymbolTextureFactory';

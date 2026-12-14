/**
 * Typed configuration of the reel engine.
 *
 * The model follows the block-strip reel architecture:
 *  - a reel strip holds `iconsInReel = blocks × visibleRows` icon slots;
 *  - block 0 receives new symbols, block 1 is the visible window, the last block is a copy buffer;
 *  - every reel has its own parameter object (rows, size, offset, speed, layer thresholds),
 *    which is what makes asymmetric boards possible.
 *
 * `StructureConfig` changes rebuild the reel sets. Everything else is applied live.
 */

export type SymbolId = number;

/** Speed modes of the spin; each mode has its own loop/stop timing and its own stop curve. */
export type SpeedType = 'standard' | 'fast' | 'turbo';

/** Which reel set receives spin / stop / force commands (routed by ActiveReelsStore). */
export type ActiveSet = 'main' | 'boards';

export type VerticalAlign = 'top' | 'center' | 'bottom' | 'manual';

export type SymbolArt =
  | 'cherry'
  | 'lemon'
  | 'orange'
  | 'plum'
  | 'grapes'
  | 'watermelon'
  | 'star'
  | 'bell'
  | 'seven'
  | 'bar'
  | 'strawberry'
  | 'diamond';

export interface SymbolShapeDef {
  readonly id: SymbolId;
  readonly name: string;
  /** Emoji used by DOM UI (chips, legends); the reel itself uses the procedural art. */
  readonly glyph: string;
  readonly art: SymbolArt;
  /** Main colour, also used as the UI chip background. */
  readonly colorA: number;
  /** Relative frequency used by the random result provider. */
  readonly weight: number;
  /** Special symbols drive stretch, fix small-reel cells and may change layer. */
  readonly special: boolean;
}

/** Parameters of ONE reel. The main board has one entry per reel. */
export interface ReelParams {
  readonly visibleRows: number;
  /** Strip length in blocks; `iconsInReel = blocks × visibleRows`. Minimum 3. */
  readonly blocks: number;
  readonly iconWidth: number;
  readonly iconHeight: number;
  /** Vertical shift of this reel (asymmetric layouts), used when align is `manual`. */
  readonly offsetY: number;
  /** Base duration of one loop repeat before the speed-type factors are applied. */
  readonly speedDuration: number;
  /** Stop progress per visible row (top → bottom) at which a layer-changing symbol moves up. */
  readonly layerThresholds: readonly number[];
}

export interface MainBoardConfig {
  readonly reelCount: number;
  /** Per-reel params; index i belongs to reel i. */
  readonly reels: readonly ReelParams[];
  readonly reelSpacing: number;
  readonly align: VerticalAlign;
}

export interface SmallBoardsConfig {
  readonly boards: number;
  readonly columns: number;
  readonly rows: number;
  /** One cell = one reel with `visibleRows: 1`. */
  readonly cell: ReelParams;
  readonly cellSpacing: number;
  readonly boardSpacing: number;
}

export interface StructureConfig {
  readonly main: MainBoardConfig;
  readonly small: SmallBoardsConfig;
  readonly symbolCount: number;
}

/** Duration factors that turn the base `speedDuration` into loop / stop durations per speed type. */
export interface SpeedFactors {
  /** loop duration = speedDuration / loopDivisor */
  readonly loopDivisor: number;
  /** stop duration = speedDuration × stopFactor */
  readonly stopFactor: number;
}

/** Parametric stop curve; compiled into a GSAP CustomEase SVG path. */
export interface StopCurveParams {
  /** Normalised time at which the reel first reaches the target. */
  readonly landTime: number;
  /** How far past the target the reel travels, as a fraction of the stop distance. */
  readonly overshoot: number;
  /** Normalised time of the overshoot peak (after landTime). */
  readonly peakTime: number;
  /** Initial slope of the curve; 1 = linear start. */
  readonly entrySlope: number;
}

export type CurveKey = SpeedType | 'small' | 'stretch';

export interface CurvesConfig {
  readonly byKey: Readonly<Record<CurveKey, StopCurveParams>>;
  /** Entry slope is derived so the stop starts exactly at loop speed (no velocity jump). */
  readonly matchLoopSpeed: boolean;
  /** Overshoot shrinks with the reel index (0 = off, 1 = last reel has none). */
  readonly overshootDecayByReel: number;
}

export interface IntroConfig {
  readonly enabled: boolean;
  readonly duration: number;
  /** Wind-up distance as a fraction of icon height. */
  readonly distance: number;
}

export interface ResponseConfig {
  /** Simulated server latency between spin start and stopAll(result). Local timer, no network. */
  readonly delayMs: number;
  /** When on, the response is only delivered by an explicit `deliverResponse()` call. */
  readonly manual: boolean;
  readonly seed: number;
  /** Probability multiplier for special symbols. */
  readonly specialBoost: number;
}

export interface UpperLayerConfig {
  readonly enabled: boolean;
  /** Symbols that move to the upper layer while landing. */
  readonly layerChangingSymbols: readonly SymbolId[];
}

export interface StretchConfig {
  readonly enabled: boolean;
  /** Special symbols that must be due on the reels before reel N to stretch reel N. */
  readonly triggerCount: number;
  /** Extra loop repeats played by a stretched reel before it may stop. */
  readonly loops: number;
}

export interface SmallBehaviourConfig {
  /** Cells that land a special symbol become fixed and skip later spins. */
  readonly fixOnSpecial: boolean;
}

export interface DebugConfig {
  /** Disables reel masks and draws block bands so the strip mechanics are visible. */
  readonly showStrip: boolean;
  /** Outlines the upper-layer twin of every reel. */
  readonly showUpperTwins: boolean;
  /** Off-screen icons of reels at rest get `renderable = false`. */
  readonly cullOffscreen: boolean;
}

export interface TimingConfig {
  readonly speedType: SpeedType;
  readonly speedFactors: Readonly<Record<SpeedType, SpeedFactors>>;
  readonly smallSpeedFactors: Readonly<Record<SpeedType, SpeedFactors>>;
  readonly intro: IntroConfig;
  readonly curves: CurvesConfig;
  readonly timeScale: number;
  /** Landing icons play a squash "drop" at the moment the stop curve first reaches the target. */
  readonly dropOnLand: boolean;
}

export interface ReelEngineConfig {
  readonly activeSet: ActiveSet;
  readonly structure: StructureConfig;
  readonly timing: TimingConfig;
  readonly response: ResponseConfig;
  readonly upperLayer: UpperLayerConfig;
  readonly stretch: StretchConfig;
  readonly small: SmallBehaviourConfig;
  readonly debug: DebugConfig;
}

/** Recursive partial used for live config patches; arrays are replaced as a whole. */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly (infer _U)[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};

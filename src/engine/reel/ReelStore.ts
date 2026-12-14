import { makeAutoObservable } from 'mobx';
import type { SpeedType, SymbolId } from '../config/types';

export type ReelPhase = 'idle' | 'intro' | 'loop' | 'stretch' | 'stop' | 'stopped' | 'fixed';

export const REEL_FLAGS = [
  'rotating',
  'introComplete',
  'inLoopAnimation',
  'firstLoop',
  'responseReady',
  'canStop',
  'stopCalled',
  'inStopAnimation',
  'stopComplete',
  'isForceStop',
  'canRotate',
  'isFixed',
] as const;

export type ReelFlag = (typeof REEL_FLAGS)[number];

/**
 * Observable state of one reel, modelled as independent flags. Controllers and the reels
 * controller react to individual flags (e.g. `inStopAnimation` of reel i unlocks `canStop`
 * of reel i+1). `phase` is only a derived, human-readable summary for the inspector.
 */
export class ReelStore {
  rotating = false;
  introComplete = false;
  inLoopAnimation = false;
  firstLoop = true;
  responseReady = false;
  responseData: SymbolId[] | null = null;
  canStop = false;
  stopCalled = false;
  inStopAnimation = false;
  stopComplete = false;
  isForceStop = false;
  canRotate = true;
  /** Small-reel cells only: a fixed cell keeps its symbol and does not spin. */
  isFixed = false;
  stretchLoopsLeft = 0;
  spinGameSpeedType: SpeedType = 'standard';
  loopRepeats = 0;
  symbols: SymbolId[];

  constructor(
    readonly index: number,
    initialSymbols: SymbolId[],
  ) {
    this.symbols = initialSymbols;
    makeAutoObservable(this, { index: false }, { autoBind: true });
  }

  /** Force / turbo stop is only possible once the reel is looping and knows its result. */
  get canTurboStop(): boolean {
    return this.responseReady && this.rotating && this.introComplete && this.inLoopAnimation;
  }

  get stretching(): boolean {
    return this.inLoopAnimation && this.canStop && this.stretchLoopsLeft > 0;
  }

  get phase(): ReelPhase {
    if (this.isFixed) return 'fixed';
    if (!this.rotating) return this.stopComplete ? 'stopped' : 'idle';
    if (!this.introComplete) return 'intro';
    if (this.inStopAnimation && !this.stopComplete) return 'stop';
    if (this.stopComplete) return 'stopped';
    return this.stretching ? 'stretch' : 'loop';
  }

  setSpinGameSpeedType(value: SpeedType): void {
    this.spinGameSpeedType = value;
  }

  setRotating(value: boolean): void {
    this.rotating = value;
  }

  setIntroComplete(value: boolean): void {
    this.introComplete = value;
  }

  setInLoopAnimation(value: boolean): void {
    this.inLoopAnimation = value;
  }

  setFirstLoop(value: boolean): void {
    this.firstLoop = value;
  }

  setCanStop(value: boolean): void {
    this.canStop = value;
  }

  setStopCalled(value: boolean): void {
    this.stopCalled = value;
  }

  setInStopAnimation(value: boolean): void {
    this.inStopAnimation = value;
  }

  setStopComplete(value: boolean): void {
    this.stopComplete = value;
  }

  setIsForceStop(value: boolean): void {
    this.isForceStop = value;
  }

  setIsFixed(value: boolean): void {
    this.isFixed = value;
  }

  setStretchLoops(value: number): void {
    this.stretchLoopsLeft = value;
  }

  consumeStretchLoop(): void {
    this.stretchLoopsLeft = Math.max(0, this.stretchLoopsLeft - 1);
  }

  countLoopRepeat(): void {
    this.loopRepeats++;
  }

  initFromResponse(data: SymbolId[]): void {
    this.responseData = data;
    this.responseReady = true;
  }

  setSymbols(symbols: SymbolId[]): void {
    this.symbols = symbols;
  }

  resetOnStartSpin(): void {
    this.canRotate = false;
    this.firstLoop = true;
    this.stopCalled = false;
    this.introComplete = false;
    this.stopComplete = false;
    this.inStopAnimation = false;
    this.inLoopAnimation = false;
    this.loopRepeats = 0;
  }

  resetWhenReelStop(): void {
    this.canRotate = true;
    this.responseData = null;
    this.responseReady = false;
    this.isForceStop = false;
    this.canStop = false;
    this.rotating = false;
    this.inStopAnimation = false;
    this.introComplete = false;
    this.inLoopAnimation = false;
    this.stretchLoopsLeft = 0;
  }

  initialReset(): void {
    this.resetWhenReelStop();
    this.stopCalled = false;
    this.stopComplete = false;
    this.firstLoop = true;
    this.loopRepeats = 0;
  }
}

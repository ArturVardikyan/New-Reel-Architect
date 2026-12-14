import { makeAutoObservable } from 'mobx';
import type { SpeedType } from '../config/types';

/** Observable state of one reel set (the main board or one small-reel board). */
export class ReelsStore {
  isReelsRotating = false;
  canStopGlobal = false;
  isForceStop = false;
  allReelsStop = true;
  responseDelivered = false;
  spinGameSpeedType: SpeedType = 'standard';
  /** Unit indexes taking part in the current spin, in stop order (fixed cells excluded). */
  participants: number[] = [];

  constructor(readonly name: string) {
    makeAutoObservable(this, { name: false }, { autoBind: true });
  }

  setSpinGameSpeedType(value: SpeedType): void {
    this.spinGameSpeedType = value;
  }

  setCanStopGlobal(value: boolean): void {
    this.canStopGlobal = value;
  }

  setIsForceStop(value: boolean): void {
    this.isForceStop = value;
  }

  setResponseDelivered(value: boolean): void {
    this.responseDelivered = value;
  }

  resetForStartSpin(participants: number[]): void {
    this.participants = participants;
    this.isForceStop = false;
    this.canStopGlobal = false;
    this.allReelsStop = false;
    this.responseDelivered = false;
    this.isReelsRotating = true;
  }

  resetAfterAllReelsStopComplete(): void {
    this.isReelsRotating = false;
    this.allReelsStop = true;
    this.isForceStop = false;
  }

  hardReset(): void {
    this.resetAfterAllReelsStopComplete();
    this.canStopGlobal = false;
    this.responseDelivered = false;
    this.participants = [];
  }
}

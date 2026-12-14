import { describe, expect, it } from 'vitest';
import { runInAction } from 'mobx';
import { ReelStore } from '../reel/ReelStore';

const act = (fn: () => void) => runInAction(fn);

describe('ReelStore flags and derived phase', () => {
  it('walks idle → intro → loop → stop → stopped', () => {
    const s = new ReelStore(0, [1, 2, 3]);
    expect(s.phase).toBe('idle');
    act(() => {
      s.resetOnStartSpin();
      s.setRotating(true);
    });
    expect(s.phase).toBe('intro');
    act(() => {
      s.setIntroComplete(true);
      s.setInLoopAnimation(true);
    });
    expect(s.phase).toBe('loop');
    act(() => {
      s.setInStopAnimation(true);
      s.setInLoopAnimation(false);
    });
    expect(s.phase).toBe('stop');
    act(() => s.setStopComplete(true));
    expect(s.phase).toBe('stopped');
    act(() => s.resetWhenReelStop());
    expect(s.phase).toBe('stopped');
    expect(s.rotating).toBe(false);
  });

  it('canTurboStop needs response, rotation, intro and loop', () => {
    const s = new ReelStore(0, [1]);
    act(() => {
      s.setRotating(true);
      s.setIntroComplete(true);
      s.setInLoopAnimation(true);
    });
    expect(s.canTurboStop).toBe(false);
    act(() => s.initFromResponse([4]));
    expect(s.canTurboStop).toBe(true);
  });

  it('stretching = looping with canStop and loops left', () => {
    const s = new ReelStore(0, [1]);
    act(() => {
      s.setRotating(true);
      s.setIntroComplete(true);
      s.setInLoopAnimation(true);
      s.setCanStop(true);
      s.setStretchLoops(2);
    });
    expect(s.phase).toBe('stretch');
    act(() => {
      s.consumeStretchLoop();
      s.consumeStretchLoop();
      s.consumeStretchLoop();
    });
    expect(s.stretchLoopsLeft).toBe(0);
    expect(s.phase).toBe('loop');
  });

  it('a fixed cell reports fixed regardless of other flags', () => {
    const s = new ReelStore(0, [1]);
    act(() => s.setIsFixed(true));
    expect(s.phase).toBe('fixed');
  });
});

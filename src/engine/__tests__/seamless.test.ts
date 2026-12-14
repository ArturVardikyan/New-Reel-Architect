import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../config/defaults';
import type { DeepPartial, ReelEngineConfig } from '../config/types';
import type { ReelEngine } from '../ReelEngine';
import type { ReelUnit } from '../reels/BaseReelsController';
import { ManualClock, createEngine } from './harness';

/**
 * The production-readiness check of the strip: on every rendered frame, any piece of a symbol
 * that was already visible in the reel window must still show the same symbol at the position
 * the strip motion moved it to. A symbol may only change while it is completely outside the
 * window, and the loop wrap (jump back to posStart) must be invisible.
 */

interface Piece {
  readonly top: number;
  readonly symbol: number;
}

const EPS = 0.5;

function visiblePieces(unit: ReelUnit): Piece[] {
  const { iconHeight: h } = unit.view.params;
  const windowH = unit.view.visibleRows * h;
  const y = unit.view.stripY;
  const out: Piece[] = [];
  unit.view.icons.forEach((icon, i) => {
    const top = y + i * h;
    if (top + h > EPS && top < windowH - EPS) out.push({ top, symbol: icon.iconNumber });
  });
  return out;
}

class SeamlessProbe {
  private readonly prev = new Map<ReelUnit, { y: number; pieces: Piece[] }>();
  readonly violations: string[] = [];

  constructor(private readonly units: () => ReelUnit[]) {}

  /** Called after every rendered frame. */
  check(): void {
    for (const unit of this.units()) {
      const { iconHeight: h, blocks } = unit.view.params;
      const V = unit.view.visibleRows;
      const windowH = V * h;
      const loopDistance = (blocks - 1) * V * h;
      const y = unit.view.stripY;
      const pieces = visiblePieces(unit);
      const before = this.prev.get(unit);
      this.prev.set(unit, { y, pieces });
      if (!before) continue;

      let delta = y - before.y;
      // The loop wrap jumps back by exactly one loop distance; on screen that is continuous motion.
      if (delta < -loopDistance / 2) delta += loopDistance;
      if (delta > loopDistance / 2) delta -= loopDistance;

      for (const piece of pieces) {
        const prevTop = piece.top - delta;
        const wasVisible = prevTop + h > EPS && prevTop < windowH - EPS;
        if (!wasVisible) continue;
        const match = before.pieces.find((p) => Math.abs(p.top - prevTop) < EPS);
        if (!match) {
          this.violations.push(`${unit.controller.label}: content at ${prevTop.toFixed(1)} vanished (gap or jump), phase ${unit.store.phase}`);
        } else if (match.symbol !== piece.symbol) {
          this.violations.push(`${unit.controller.label}: symbol ${match.symbol} → ${piece.symbol} while visible, phase ${unit.store.phase}`);
        }
      }
      // A visible gap: part of the window not covered by any icon.
      const covered = pieces.reduce((sum, p) => sum + Math.min(p.top + h, windowH) - Math.max(p.top, 0), 0);
      if (covered < windowH - EPS) this.violations.push(`${unit.controller.label}: ${(windowH - covered).toFixed(1)}px of the window is empty, phase ${unit.store.phase}`);
    }
  }

  forget(): void {
    this.prev.clear();
  }
}

let clock: ManualClock;
let engine: ReelEngine;

beforeEach(() => {
  clock = new ManualClock();
});

afterEach(() => {
  engine?.destroy();
  clock.dispose();
});

const units = () => [...(engine.active.reelsController?.units ?? []), ...engine.active.smallReelsControllers.flatMap((b) => b.units)];

function run(patch: DeepPartial<ReelEngineConfig>, spins: number, action?: (spin: number) => void): string[] {
  engine = createEngine({ response: { specialBoost: 3 }, ...patch }).engine;
  const probe = new SeamlessProbe(units);
  const off = clock.onFrame(() => probe.check());
  for (let s = 0; s < spins; s++) {
    let done = false;
    const offDone = engine.events.on('spin:complete', () => (done = true));
    engine.spin();
    action?.(s);
    clock.until(() => done, 40);
    offDone();
    clock.advance(0.3);
  }
  off();
  return [...new Set(probe.violations)].slice(0, 8);
}

const reels = (fn: (r: (typeof DEFAULT_CONFIG.structure.main.reels)[number], i: number) => object) =>
  DEFAULT_CONFIG.structure.main.reels.map((r, i) => ({ ...r, ...fn(r, i) }));

describe('the strip never changes a symbol in front of the player', () => {
  it.each([
    ['standard with intro', {}],
    ['fast', { timing: { speedType: 'fast' } }],
    ['turbo', { timing: { speedType: 'turbo' } }],
    ['intro off', { timing: { intro: { enabled: false } } }],
    ['4 blocks × 4 rows', { structure: { main: { reels: reels(() => ({ visibleRows: 4, blocks: 4 })) } } }],
    ['5 blocks, pyramid', { structure: { main: { reels: reels((_, i) => ({ blocks: 5, visibleRows: [3, 4, 5, 4, 3, 3, 3][i] })) } } }],
    ['stretch', { stretch: { triggerCount: 1, loops: 3 }, response: { specialBoost: 8 } }],
    ['small-reel boards', { activeSet: 'boards' }],
  ] as [string, DeepPartial<ReelEngineConfig>][])('%s', (_, patch) => {
    expect(run(patch, 3)).toEqual([]);
  });

  it('force stop in the middle of the loop', () => {
    expect(
      run({}, 3, () => {
        clock.advance(0.55);
        engine.forceStop();
      }),
    ).toEqual([]);
  });

  it('force stop while reels are already stopping', () => {
    expect(
      run({ response: { delayMs: 0 } }, 3, () => {
        clock.until(() => engine.inspect().some((u) => u.phase === 'stop'));
        engine.forceStop();
      }),
    ).toEqual([]);
  });

  it('live re-timing and speed changes during the loop', () => {
    expect(
      run({ response: { delayMs: 1500 } }, 2, (s) => {
        clock.advance(0.5);
        engine.configure({ timing: { speedType: s % 2 ? 'fast' : 'turbo' } });
        clock.advance(0.3);
        engine.configure({ structure: { main: { reels: reels(() => ({ speedDuration: 0.8 })) } } });
      }),
    ).toEqual([]);
  });
});

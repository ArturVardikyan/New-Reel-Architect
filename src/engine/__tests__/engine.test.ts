import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gsap } from 'gsap';
import { DEFAULT_CONFIG } from '../config/defaults';
import type { ReelEngine } from '../ReelEngine';
import { ManualClock, createEngine, record, replay, spinToEnd } from './harness';

let clock: ManualClock;
let engines: ReelEngine[] = [];

const make = (...args: Parameters<typeof createEngine>) => {
  const built = createEngine(...args);
  engines.push(built.engine);
  return built.engine;
};

const mainUnits = (engine: ReelEngine) => engine.active.reelsController?.units ?? [];

beforeEach(() => {
  clock = new ManualClock();
});

afterEach(() => {
  for (const e of engines) e.destroy();
  engines = [];
  clock.dispose();
});

describe('deterministic results', () => {
  const scenarios: [string, Parameters<typeof createEngine>[0]][] = [
    ['standard 5×3', {}],
    ['fast', { timing: { speedType: 'fast' } }],
    ['turbo', { timing: { speedType: 'turbo' } }],
    ['5×4 with 4 blocks', { structure: { main: { reels: DEFAULT_CONFIG.structure.main.reels.map((r) => ({ ...r, visibleRows: 4, blocks: 4 })) } } }],
    ['pyramid 3-4-5-4-3', { structure: { main: { reels: DEFAULT_CONFIG.structure.main.reels.map((r, i) => ({ ...r, visibleRows: [3, 4, 5, 4, 3, 3, 3][i] })) } } }],
    ['intro off', { timing: { intro: { enabled: false } } }],
  ];

  it.each(scenarios)('%s: every landed grid equals the replayed seeded response', (_, patch) => {
    const engine = make({ ...patch, response: { specialBoost: 3 } });
    const ref = replay(engine);
    for (let spin = 0; spin < 3; spin++) {
      const expected = ref.nextGrid('main');
      const { started, result } = spinToEnd(engine, clock);
      expect(started).toBe(true);
      expect(result.grids.main).toEqual(expected);
    }
  });
});

describe('stop orchestration', () => {
  it('standard: reels land left to right (domino through inStopAnimation)', () => {
    const engine = make({ stretch: { enabled: false } });
    const rec = record(engine, 'reel:landed');
    spinToEnd(engine, clock);
    expect(rec.log.map((e) => e.payload.reel)).toEqual(['M0', 'M1', 'M2', 'M3', 'M4']);
  });

  it('turbo: every reel lands on the same frame', () => {
    const engine = make({ timing: { speedType: 'turbo' } });
    const frames: number[] = [];
    let frame = 0;
    const off = clock.onFrame(() => frame++);
    engine.events.on('reel:landed', () => frames.push(frame));
    spinToEnd(engine, clock);
    off();
    expect(new Set(frames).size).toBe(1);
  });

  it('a reel that starts stopping never freezes the other reels for a frame', () => {
    // Regression: killing tweens inside onRepeat used to make every later tween skip that frame.
    const engine = make({ timing: { intro: { enabled: false } }, stretch: { enabled: false } });
    const units = mainUnits(engine);
    const last = new Map<number, number>();
    let frozen = 0;
    const off = clock.onFrame(() => {
      units.forEach((u, i) => {
        if (u.store.inLoopAnimation && !u.store.stopCalled && last.has(i) && last.get(i) === u.view.stripY) frozen++;
        last.set(i, u.view.stripY);
      });
    });
    spinToEnd(engine, clock);
    off();
    expect(frozen).toBe(0);
  });

  it('manual response: reels keep looping until the response arrives', () => {
    const engine = make({ response: { manual: true } });
    engine.spin();
    clock.advance(3);
    expect(engine.awaitingResponse).toBe(true);
    expect(engine.inspect().filter((u) => u.set === 'main').every((u) => u.phase === 'loop')).toBe(true);
    let done = false;
    engine.events.on('spin:complete', () => (done = true));
    engine.deliverResponse();
    clock.until(() => done);
    expect(engine.active.isRotating).toBe(false);
  });

  it('force stop ends the spin sooner and keeps the results exact', () => {
    const normal = make({ stretch: { enabled: false } });
    normal.spin();
    const normalTime = clock.until(() => !normal.active.isRotating);

    const forced = make({ stretch: { enabled: false } });
    const ref = replay(forced);
    const expected = ref.nextGrid('main');
    let grid: unknown = null;
    forced.events.on('spin:complete', (p) => (grid = p.grids.main));
    forced.spin();
    clock.advance(0.6);
    forced.forceStop();
    const rest = clock.until(() => grid !== null);
    expect(0.6 + rest).toBeLessThan(normalTime);
    expect(grid).toEqual(expected);
  });

  it('stretch: reels after enough specials play extra loop repeats and glow', () => {
    const engine = make({ response: { specialBoost: 8 }, stretch: { triggerCount: 1, loops: 3 } });
    const rec = record(engine, 'stretch:start', 'stretch:end');
    for (let i = 0; i < 3; i++) spinToEnd(engine, clock);
    const starts = rec.log.filter((e) => e.type === 'stretch:start').length;
    const ends = rec.log.filter((e) => e.type === 'stretch:end').length;
    expect(starts).toBeGreaterThan(0);
    expect(ends).toBe(starts);
    expect(rec.log.every((e) => e.payload.reel !== 'M0')).toBe(true);
  });
});

describe('upper layer twins', () => {
  it('twin y equals reel y on every rendered frame, through captures', () => {
    const engine = make({ response: { specialBoost: 8 } });
    let maxDrift = 0;
    const off = clock.onFrame(() => {
      for (const u of mainUnits(engine)) if (u.upper) maxDrift = Math.max(maxDrift, Math.abs(u.view.stripY - u.upper.view.stripY));
    });
    const rec = record(engine, 'icon:captured');
    for (const speedType of ['standard', 'fast', 'turbo'] as const) {
      engine.configure({ timing: { speedType } });
      for (let i = 0; i < 2; i++) spinToEnd(engine, clock);
    }
    off();
    expect(rec.log.length).toBeGreaterThan(0);
    expect(maxDrift).toBeLessThan(0.001);
  });

  it('captured icons sit in the twin after landing and return to the reel on the next loop', () => {
    const engine = make({ response: { specialBoost: 8 } });
    spinToEnd(engine, clock);
    const captured = () => mainUnits(engine).reduce((n, u) => n + (u.upper?.store.capturedCount ?? 0), 0);
    expect(captured()).toBeGreaterThan(0);
    // Hold the response so every reel reaches its loop at the same time.
    engine.configure({ response: { manual: true } });
    engine.spin();
    clock.until(() => mainUnits(engine).every((u) => u.store.inLoopAnimation));
    expect(captured()).toBe(0);
    expect(mainUnits(engine).every((u) => u.view.icons.every((icon) => icon.isAtActualParent))).toBe(true);
  });

  it('a disabled upper layer captures nothing', () => {
    const engine = make({ response: { specialBoost: 8 }, upperLayer: { enabled: false } });
    const rec = record(engine, 'icon:captured');
    spinToEnd(engine, clock);
    expect(rec.log).toHaveLength(0);
  });
});

describe('small-reel boards', () => {
  it('fixed cells leave the spin and keep their symbols; results stay exact', () => {
    const engine = make({ activeSet: 'boards', structure: { small: { boards: 2 } }, response: { specialBoost: 4 } });
    const ref = replay(engine);
    const previous: Record<string, number[][]> = {};
    let fixedSeen = 0;
    for (let spin = 0; spin < 4; spin++) {
      const expected = { board0: ref.nextGrid('board0'), board1: ref.nextGrid('board1') };
      const { result } = spinToEnd(engine, clock);
      for (const board of ['board0', 'board1'] as const) {
        const grid = result.grids[board];
        if (!grid) continue;
        expected[board].forEach((col, i) => {
          if (col) expect(grid[i]).toEqual(col);
          else {
            fixedSeen++;
            expect(grid[i]).toEqual(previous[board][i]);
          }
        });
        previous[board] = grid;
      }
    }
    expect(fixedSeen).toBeGreaterThan(0);
  });

  it('every cell has its own mask (no overlap between neighbours)', () => {
    const engine = make({ activeSet: 'boards' });
    const units = engine.active.smallReelsControllers.flatMap((b) => b.units);
    const masks = units.map((u) => u.view.strip.mask);
    expect(masks.every(Boolean)).toBe(true);
    expect(new Set(masks).size).toBe(units.length);
  });

  it('a board whose cells are all fixed is complete and the spin is rejected', () => {
    const engine = make({ activeSet: 'boards', structure: { small: { boards: 1, columns: 2, rows: 1 } } });
    engine.toggleFixed(0, 0);
    engine.toggleFixed(0, 1);
    const rec = record(engine, 'spin:rejected');
    expect(engine.spin()).toBe(false);
    expect(rec.log).toHaveLength(1);
  });
});

describe('live configuration', () => {
  it('speedDuration re-times a looping reel without changing its phase or rebuilding', () => {
    const engine = make({ response: { manual: true } });
    const rec = record(engine, 'engine:built');
    engine.spin();
    clock.advance(1);
    const unit = mainUnits(engine)[0];
    const y = unit.view.stripY;
    const progress = unit.view.progress;
    engine.configure({ structure: { main: { reels: engine.currentConfig.structure.main.reels.map((r) => ({ ...r, speedDuration: 1.2 })) } } });
    expect(unit.view.stripY).toBeCloseTo(y);
    expect(unit.view.progress).toBeCloseTo(progress);
    expect(rec.log).toHaveLength(0);
    clock.frame();
    expect(Math.abs(unit.view.stripY - (unit.upper?.view.stripY ?? 0))).toBeLessThan(0.001);
  });

  it('switching to turbo during the intro chain starts the waiting reels', () => {
    const engine = make({ response: { manual: true }, timing: { intro: { enabled: true, duration: 0.5 } } });
    engine.spin();
    clock.advance(0.1);
    expect(mainUnits(engine).filter((u) => u.store.introComplete || u.view.progress > 0).length).toBeLessThan(5);
    engine.configure({ timing: { speedType: 'turbo' } });
    clock.advance(0.8);
    expect(mainUnits(engine).every((u) => u.store.inLoopAnimation)).toBe(true);
  });

  it('a pending response is re-planned when the delay or manual mode changes', () => {
    const engine = make({ response: { delayMs: 10000 } });
    engine.spin();
    clock.advance(0.5);
    engine.configure({ response: { delayMs: 0 } });
    clock.advance(0.1);
    expect(engine.awaitingResponse).toBe(false);
  });

  it('seed changes are live; geometry changes rebuild', () => {
    const engine = make();
    const rec = record(engine, 'engine:built');
    engine.configure({ response: { seed: 1234, specialBoost: 2 } });
    expect(rec.log).toHaveLength(0);
    engine.configure({ structure: { main: { reelCount: 3 } } });
    expect(rec.log).toHaveLength(1);
    expect(mainUnits(engine)).toHaveLength(3);
  });
});

describe('lifecycle and resources', () => {
  const liveTweens = () => gsap.globalTimeline.getChildren(true, true, false).length;

  it('reset in the middle of a spin leaves no animations and idle reels', () => {
    const engine = make();
    engine.spin();
    clock.advance(0.7);
    engine.reset();
    clock.frame();
    expect(engine.diagnostics().engineTweens).toBe(0);
    expect(engine.active.isRotating).toBe(false);
  });

  it('rebuild during a spin keeps the display tree size stable', () => {
    const engine = make();
    const size = engine.diagnostics().displayObjects;
    for (let i = 0; i < 5; i++) {
      engine.spin();
      clock.advance(0.4);
      engine.rebuild();
    }
    expect(engine.diagnostics().displayObjects).toBe(size);
    expect(engine.diagnostics().engineTweens).toBe(0);
  });

  it('destroy releases every tween and listener', () => {
    const engine = make();
    engine.spin();
    clock.advance(0.5);
    engine.destroy();
    engines = engines.filter((e) => e !== engine);
    expect(engine.events.listenerCount).toBe(0);
    expect(liveTweens()).toBe(0);
  });

  it('a finished spin leaves zero engine tweens', () => {
    const engine = make({ response: { specialBoost: 4 } });
    spinToEnd(engine, clock);
    clock.advance(0.5);
    expect(engine.diagnostics().engineTweens).toBe(0);
  });
});

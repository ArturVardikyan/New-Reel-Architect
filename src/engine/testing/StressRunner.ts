import { SeededRandom } from '../core/SeededRandom';
import type { EngineDiagnostics, ReelEngine } from '../ReelEngine';

export type StressScenario = 'rapid-spin' | 'force-stop' | 'reset-mid-spin' | 'destroy-recreate';

export interface StressOptions {
  readonly scenario: StressScenario;
  readonly iterations: number;
  readonly seed: number;
  /** Upper bound for the random interruption delay, in ms. */
  readonly maxInterruptMs: number;
  readonly onProgress?: (done: number, total: number) => void;
}

export interface LeakDelta {
  readonly metric: keyof Pick<EngineDiagnostics, 'engineTweens' | 'gsapGlobalTweens' | 'displayObjects' | 'textures' | 'listeners' | 'capturedIcons'>;
  readonly before: number;
  readonly after: number;
}

export interface StressReport {
  readonly scenario: StressScenario;
  readonly iterations: number;
  readonly completedSpins: number;
  readonly interruptions: number;
  readonly rejectedSpins: number;
  readonly durationMs: number;
  readonly deltas: readonly LeakDelta[];
  readonly leaks: readonly LeakDelta[];
  readonly cancelled: boolean;
  readonly errors: readonly string[];
}

const METRICS: LeakDelta['metric'][] = ['engineTweens', 'gsapGlobalTweens', 'displayObjects', 'textures', 'listeners', 'capturedIcons'];

/**
 * UI-independent stress harness. It drives a ReelEngine through deterministic
 * (seeded) interruption scenarios and compares resource counters before and after,
 * so leaks of tweens, display objects, textures or listeners become visible numbers.
 */
export class StressRunner {
  private cancelled = false;

  constructor(private readonly engine: ReelEngine) {}

  cancel(): void {
    this.cancelled = true;
  }

  async run(options: StressOptions): Promise<StressReport> {
    this.cancelled = false;
    const rng = new SeededRandom(options.seed);
    const errors: string[] = [];
    let completedSpins = 0;
    let interruptions = 0;
    let rejectedSpins = 0;

    // Fixing cells legitimately adds markers to the scene; it is paused so the before/after
    // comparison only shows real resource growth. Responses must arrive on their own.
    const { small, response } = this.engine.currentConfig;
    this.engine.configure({ small: { fixOnSpecial: false }, response: { manual: false } });

    this.engine.reset();
    await this.settle();
    const before = this.engine.diagnostics();
    const startedAt = performance.now();

    const offComplete = this.engine.events.on('spin:complete', () => completedSpins++);
    const offRejected = this.engine.events.on('spin:rejected', () => rejectedSpins++);

    try {
      for (let i = 0; i < options.iterations && !this.cancelled; i++) {
        if (!this.engine.spin()) {
          this.engine.reset();
          await nextFrame();
          continue;
        }
        const interruptAt = rng.next() * options.maxInterruptMs;
        switch (options.scenario) {
          case 'rapid-spin':
            await this.waitForComplete(30000);
            break;
          case 'force-stop':
            await wait(interruptAt);
            this.engine.forceStop();
            interruptions++;
            await this.waitForComplete(30000);
            break;
          case 'reset-mid-spin':
            await wait(interruptAt);
            this.engine.reset();
            interruptions++;
            await nextFrame();
            break;
          case 'destroy-recreate':
            await wait(interruptAt);
            this.engine.rebuild();
            interruptions++;
            await nextFrame();
            break;
        }
        options.onProgress?.(i + 1, options.iterations);
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    } finally {
      offComplete();
      offRejected();
    }

    this.engine.reset();
    await this.settle();
    const after = this.engine.diagnostics();
    this.engine.configure({ small: { fixOnSpecial: small.fixOnSpecial }, response: { manual: response.manual } });
    const deltas = METRICS.map((metric) => ({ metric, before: before[metric], after: after[metric] }));
    return {
      scenario: options.scenario,
      iterations: options.iterations,
      completedSpins,
      interruptions,
      rejectedSpins,
      durationMs: performance.now() - startedAt,
      deltas,
      leaks: deltas.filter((d) => d.after > d.before),
      cancelled: this.cancelled,
      errors,
    };
  }

  private waitForComplete(timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        off();
        reject(new Error(`spin did not complete within ${timeoutMs} ms`));
      }, timeoutMs);
      const off = this.engine.events.on('spin:complete', () => {
        window.clearTimeout(timer);
        off();
        resolve();
      });
    });
  }

  /** Waits a few frames so GSAP can flush killed animations before measuring. */
  private async settle(): Promise<void> {
    for (let i = 0; i < 3; i++) await nextFrame();
  }
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));
const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

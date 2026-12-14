import { DEFAULT_CONFIG, type DeepPartial, type ReelEngineConfig } from '@engine/index';

export interface Scenario {
  readonly id: string;
  readonly title: string;
  /** One plain-language sentence: what the visitor is about to see. */
  readonly what: string;
  /** What to look at while it runs. */
  readonly watch: readonly string[];
  /** Where to go next to play with it. */
  readonly tweak: string;
  /** Applied on top of the defaults, so every scenario starts from a known state. */
  readonly patch: DeepPartial<ReelEngineConfig>;
  /** Set when the scenario needs the visitor to press "Send response". */
  readonly manualResponse?: boolean;
}

const slowReels = (speedDuration: number) => DEFAULT_CONFIG.structure.main.reels.map((r) => ({ ...r, speedDuration }));

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'basic',
    title: 'A normal spin',
    what: 'Five reels start one after another, spin, and stop left to right on symbols chosen by a seeded random generator.',
    watch: ['The short pull-back before each reel starts', 'The small bounce when a reel lands'],
    tweak: 'Settings → Motion → Landing curve → Edit',
    patch: {},
  },
  {
    id: 'strip',
    title: 'How a reel strip really works',
    what: 'The mask is removed and time is slowed down, so you see the whole strip: it is built from blocks the size of the visible window.',
    watch: [
      'White frame = the window the player sees; green block B is where the result lands',
      'Blue block A gets new symbols (blue flash) only while it is outside the window',
      'The bottom block is a copy of A with the same labels A1–A3: when the strip jumps back, the window shows the copy and nothing changes',
      'Green flash = the result is written into B, still outside the window',
    ],
    tweak: 'Settings → Reels → Strip length',
    patch: { debug: { showStrip: true }, timing: { timeScale: 0.25 }, response: { delayMs: 1200 } },
  },
  {
    id: 'server',
    title: 'Reels wait for the server',
    what: 'The reels keep looping until a result arrives. Here the "server" is a button: press Send response when you are ready.',
    watch: ['Status at the bottom says “Waiting for the result”; press Send result at the top', 'Reel 1 stops first, the others follow like dominoes'],
    tweak: 'Settings → Result & anticipation',
    patch: { response: { manual: true } },
    manualResponse: true,
  },
  {
    id: 'domino',
    title: 'Domino stop in slow motion',
    what: 'A reel may only stop after the reel to its left has started stopping. Slow motion makes the chain obvious.',
    watch: ['Each reel starts its stop exactly when the previous one starts landing'],
    tweak: 'Debug tools → Store flags (press `)',
    patch: { timing: { timeScale: 0.35 }, stretch: { enabled: false } },
  },
  {
    id: 'stretch',
    title: 'Anticipation (stretch)',
    what: 'When stars are already on the board, the next reels spin longer and glow, building tension before they land.',
    watch: ['Golden glow around reels that are "stretching"', 'Those reels land with a softer, longer curve'],
    tweak: 'Settings → Result & anticipation → Anticipation',
    patch: { response: { specialBoost: 6 }, stretch: { triggerCount: 1, loops: 4 } },
  },
  {
    id: 'upper',
    title: 'Stars jump over the frame',
    what: 'Special symbols move to an unmasked copy of the reel while landing, so they are drawn above the frame without moving on screen.',
    watch: ['Pink outline = the twin layer above the frame', 'A landing star crosses the frame edge during the bounce'],
    tweak: 'Settings → Upper layer',
    patch: { response: { specialBoost: 6 }, timing: { timeScale: 0.4 }, debug: { showUpperTwins: true }, stretch: { enabled: false } },
  },
  {
    id: 'boards',
    title: 'Hold & spin boards',
    what: 'Every cell is its own one-row reel. Cells that land a star stay fixed and skip the next spins until the board is full.',
    watch: ['Green frame = fixed cell', 'Press Spin a few times; you can also click a cell to fix it'],
    tweak: 'Settings → Hold boards',
    patch: { activeSet: 'boards', response: { specialBoost: 3 }, structure: { small: { boards: 2 } } },
  },
  {
    id: 'turbo',
    title: 'Turbo and slam stop',
    what: 'In turbo every reel stops on the same frame as soon as the result is known. Press Space during a spin to slam-stop it.',
    watch: ['All reels land together', 'Space while spinning = force stop'],
    tweak: 'Demo → Speed, or Settings → Motion',
    patch: { timing: { speedType: 'turbo' }, structure: { main: { reels: slowReels(0.45) } } },
  },
];

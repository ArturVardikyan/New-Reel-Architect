# Reel Architecture — Interactive Playground

[![CI](https://github.com/ArturVardikyan/New-Reel-Architect/actions/workflows/ci.yml/badge.svg)](https://github.com/ArturVardikyan/New-Reel-Architect/actions/workflows/ci.yml)

**▶ Live demo: [arturvardikyan.github.io/New-Reel-Architect](https://arturvardikyan.github.io/New-Reel-Architect/)** (runs in the browser, nothing to install)

**A slot reel engine you can take apart.** Every architectural idea behind the reels is exposed through
sliders and checkboxes. The playground also shows the store flags live, the message flow between layers,
diagnostics and stress tests.

<p align="center">
  <img src="docs/images/overview.png" alt="The playground: five fruit reels on the left, grouped settings on the right" width="880" />
</p>

It is an engineering portfolio project, **not a game**:
- no bets, balances, wins or backend;
- the "server response" is a local timer, and results come from a seeded RNG;
- every symbol is vector-drawn at runtime.

**Stack:** TypeScript (strict) · PixiJS 8 · GSAP 3 (CustomEase) · MobX 6 · React 18 · Vite 6 · Vitest

## Quick start

```bash
npm install
npm run dev      # http://localhost:5520 — the Demo mode has guided demos
npm run lint     # ESLint (typescript-eslint, React hooks rules)
npm run check    # typecheck + lint + 112 tests + production build
```

The right panel has two modes:
- **Demo**: the spin pipeline, guided demos (one click each) and six quick controls;
- **Settings**: every parameter in five sections (Reels, Motion, Server response, Upper layer, Hold boards), grouped under small titles, one control per row. Rare options sit under *Advanced*. Search filters the fields; hovering a field highlights on the stage what it affects; clicking a reel opens its settings. The landing curve opens into an editor: drag its points, compare it with another curve and watch both land side by side.
- **Show code** turns the current setup into engine code (only the values that differ from the defaults); **Copy link** gives a URL that opens the playground with the same settings.

Observation tools (store flags, message flow, performance, stress test) live in the **Debug tools** drawer under the stage (key `` ` ``).

First visit: a short introduction opens. The guided demos show:
- how the strip works;
- reels waiting for the server;
- domino stop;
- anticipation;
- symbols jumping over the frame;
- hold boards;
- turbo.

## What you can see

| Under the mask: the strip is made of blocks | Small-reel boards with fixed cells |
|---|---|
| <img src="docs/images/strip-debug.png" alt="Reel strips without mask: block A in blue, block B in green, with slot labels" width="420" /> | <img src="docs/images/boards.png" alt="Two boards of one-row reels with fixed star cells" width="420" /> |

| Guided demos | Landing curve editor |
|---|---|
| <img src="docs/images/demo.png" alt="Demo mode: the spin pipeline and guided demo cards" width="420" /> | <img src="docs/images/curve-editor.png" alt="Curve editor with two draggable points, compared with the turbo curve" width="300" /> |

| Your setup as code | Phone width |
|---|---|
| <img src="docs/images/show-code.png" alt="Show code dialog: engine setup with only the changed values" width="420" /> | <img src="docs/images/mobile.png" alt="The playground at 390 px wide" width="180" /> |

## The architecture in one picture

```
ReelEngine ──► ActiveReelsStore ──► ReelsController (main board)        ──┐
   (facade)     routes spin /   └─► SmallReelsController × N (boards)   ──┤  reactions on
                response / force                                          │  ReelStore flags
                                                                          ▼
                          ReelController ×N ──► ReelView  (masked strip of iconContainers)
                               │   ▲         └► UpperLayerReelView (unmasked twin, same tweens)
                               ▼   │ reactions
                           ReelStore (flags)
```

1. **Blocks.** `iconsInReel = blocks × visibleRows`:
   - block 0 receives new symbols;
   - block 1 is the visible window where the result lands;
   - the last block is a copy buffer.
2. **Loop.** One container tween with `repeat: -1`. `onRepeat` copies block 0 into the last block, so the jump back is invisible.
3. **Stop.** The result is written into block 1, then one CustomEase tween runs. The landing, the overshoot and the settle all live inside the curve.
4. **Flags + reactions.** `ReelStore` is a set of MobX flags, and the rules are reactions on them:
   - domino `inStopAnimation → next.canStop`;
   - intro chain;
   - turbo when every reel has `canTurboStop`;
   - force stop.
5. **Upper layer.** Each reel has an unmasked, frame-locked twin. A landing special symbol moves to the twin slot with the same index and is drawn above the frame without moving on screen.
6. **Small reels and boards.** A cell is the same Reel with one row. The cascade skips fixed cells, and `ActiveReelsStore` routes commands to the active set.
7. **Live configuration.** Only geometry rebuilds. Timing, speed, response and debug settings apply immediately, also to a spin in progress.

The reasons and trade-offs are in **[docs/DESIGN-DECISIONS.md](docs/DESIGN-DECISIONS.md)**. The concept → code → control
map is in **[docs/ARCHITECTURE-MAP.md](docs/ARCHITECTURE-MAP.md)**.

## Quality

- **112 tests** (Vitest). 60 run the real engine headless in Node. GSAP runs on a manual clock and textures are fakes,
  so every frame is deterministic. They cover:
  - exact results for every speed and layout;
  - domino order and turbo stopping on one frame;
  - manual response, force stop and stretch;
  - **twin drift = 0 on every rendered frame**;
  - **no symbol ever changes while it is visible in the window**, and the loop wrap is invisible:
    checked frame by frame for every speed, layout, force stop, stretch and live re-timing
    (`seamless.test.ts`);
  - a stopping reel never makes the other reels skip a frame;
  - fixed cells keeping their symbols;
  - live re-timing without phase loss;
  - zero tweens and listeners left after reset, rebuild and destroy.
- **52 interface tests** (Testing Library in jsdom, Pixi replaced by a fake engine with the same API) cover:
  - every control: typing, clamping, arrow and Shift steps, reset, disabled reasons, search filtering;
  - sliders that rebuild the board apply once on release; live ones apply at once;
  - the curve editor's keyboard handles, comparison and copy;
  - the app: Space spin / force stop, status line, manual "Send result", Demo/Settings, search,
    reel picked on the stage, hover outline, Reset all, Show code, Copy link and opening a shared link,
    the debug drawer and its tabs.
- **ESLint** (typescript-eslint, React hooks): the engine may not import React or the playground.
- **CI** (GitHub Actions, Node 22 and 24): typecheck, lint, tests and build on every push and PR.
- **Demo deploy:** `.github/workflows/pages.yml` builds and publishes to GitHub Pages. It runs only when started by hand.
- Every tween belongs to a `Scheduler`, so cancelling a component is one call and leaks are measurable.
- **Production build:** the app chunk is about 110 kB; PixiJS, React and GSAP/MobX are separate vendor chunks.

## Source layout

```
src/engine            no React, no DOM UI; testable headless
  ReelEngine.ts       facade: spin / deliverResponse / forceStop / reset / configure / rebuild / destroy
  animation/          StopCurve (CustomEase generator), AnimationParamsCache
  config/             typed config, defaults, deep merge, geometry vs live classification
  reel/               ReelStore (flags), ReelController, ReelView (block strip)
  upperLayer/         twin store / view / controller
  reels/              BaseReelsController, ReelsController, SmallReelsController, ActiveReelsStore, BoardView
  symbols/            SymbolArt (vector fruit set), SymbolTextureFactory, SlotIcon
  core/               EventBus, Scheduler, SeededRandom
  testing/            StressRunner (in-browser leak checks)
  __tests__/          unit + headless integration tests
src/playground        React UI; talks to the engine only through its public API
  __tests__/          interface tests (jsdom)
```

## License

MIT, see [LICENSE](LICENSE).

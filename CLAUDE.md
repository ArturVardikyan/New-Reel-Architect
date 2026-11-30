# Reel Architecture Playground — project rules

Personal portfolio project of the owner. Public repo `ArturVardikyan/New-Reel-Architect`.
Work branch: `feat/playground` (cut from `development`). **Local only: do not commit or push
unless the owner asks** (owner 18.11.2026).

## Publishing hygiene (owner 25.11.2026: personal project; the owner commits and pushes to their own GitHub by hand, Claude works only locally: no git add/commit/push ever)
- This CLAUDE.md is in `.gitignore` and stays local: it names work games and internal rules.
- Everything published is English. No work game names, internal hosts, tickets or "owner" notes in tracked files.
- `package-lock.json` must resolve from `https://registry.npmjs.org/`. This machine's npm registry is the
  company mirror, so after any `npm install` rewrite the `resolved` URLs back (verified 25.11: all 339 integrity
  hashes match the public registry). Otherwise CI `npm ci` fails and the internal host leaks.

## Purpose and hard boundaries (owner 18.11.2026)
- Only the reel concept: SlotIcon → Reel (Store/Controller/View) → ReelsContainer, upper layer
  reels, small (cell) reels, per-reel rows, anticipation. Configurable through the playground.
- **Nothing that is not about reels**: no backend, no connection/API/SignalR, no bets, balance,
  wins, lines, payouts, jackpots, tournaments, game states, no game-specific cases.
- Clean-room code. The architecture ideas come from the owner's work, but **no code, assets,
  configs, protocols or names from commercial games** (Fortune Tiger / Goat / Pots / Voyage etc.).
  Symbols are procedurally generated (`SymbolTextureFactory`).
- The old vanilla-JS code (master / development) was removed from this branch on purpose; it
  stays only in git history.

## Stack
TypeScript strict · PixiJS **8** (this project only; work projects are v7) · GSAP 3 · MobX 6 ·
React 18 · Vite 6. Dev server: `npm run dev` → http://localhost:5520 (strictPort).
Never add or change packages without the owner's approval.

## The architecture shown here is the OWNER's (owner 19.11.2026)
The playground must demonstrate the owner's block-strip reel architecture, not an invented one.
The full map is in `docs/ARCHITECTURE-MAP.md`. Do not replace these ideas with "better" ones:
- Strip = blocks: `iconsInReel = blocks × visibleRows`. Block 0 holds new symbols, block 1 is visible,
  the last block is the copy buffer. The symbol count is always a multiple of `visibleRows`.
- Loop = one container tween `posStart → posEnd` with `repeat: -1`. `onRepeat` copies block 0 into the
  last block. Stop = `setResponseSymbols` (result goes into block 1) plus one CustomEase tween to `startY`.
- `ReelStore` = flags (`canStop`, `responseReady`, `inStopAnimation`…). The phase is only derived.
  The logic is MobX reactions: domino `inStopAnimation → next.canStop`, the intro chain,
  turbo when every reel has `canTurboStop`, force.
- Upper layer = an unmasked twin with the same `iconContainers` that receives the same tweens in the
  same frame. Capture uses per-row stop-progress thresholds.
- Small reels = the same Reel with `visibleRows: 1`. The cascade skips `isFixed` cells.
  `ActiveReelsStore` routes commands to the main board or to the boards.
- Every reel window has its OWN mask. A shared mask caused cell overlap (bug 19.11).

## Config apply rules (owner 19.11.2026: every control must work instantly)
- `config/classify.ts`: only GEOMETRY (reel count, visibleRows, blocks, sizes, offsetY, spacing, boards,
  symbolCount) rebuilds. The UI debounces it during a drag (140 ms).
- Everything else is live in `ReelEngine.configure`:
  - per-reel timing (`speedDuration`, `layerThresholds`) is read through the `params()` getter;
  - a looping reel is re-timed with `retimeLoop`, keeping its phase, and the twin does the same;
  - a speed type change applies to the running spin;
  - turbo or intro-off in the middle of the intro chain starts the waiting reels (`resumePendingStarts`);
  - a response delay / manual change re-plans a pending response;
  - a seed change only replaces the provider.
- The UI tags controls: ⟳ rebuild / next stop / next spin. Untagged controls are instant.
- The upper twin's stop starts from the reel's exact y (`playStop(params, fromY)`). Otherwise the twin is up
  to a whole loop away, because the reel stops inside its own onRepeat (bug 19.11: scatter drop jumped).
  Drift is measured on the ticker after render (`maxStopDriftPx`), not inside onUpdate.

## Seamless strip rules (owner 19.11.2026: no visible symbol changes, verified by seamless.test.ts)
- Symbol work for a new spin happens in `ReelView.prepareSpin()` AT REST, before the wind-up moves the strip.
- The loop never jumps at its start: the repeat tween is created with `progress` = current position (no introOffset).
- Every stop (turbo, force too) starts on a loop boundary: `requestStop` sets `stopPending`, served in onLoopRepeat.
  Force during a running stop speeds the stop tween up (`speedUpStop`), it never restarts it.
- `Scheduler.cancel` pauses and kills on a zero-delay sweep: killing tweens inside a GSAP callback unlinks them
  from the list being walked and makes every later tween skip a frame (turbo reels landed 1 frame apart).
- Strip debug view: sharp symbols, slot names (A1.., B1..), the copy block shares block A colour AND labels so the
  wrap looks identical; flashes: blue = new symbol (outside the window only), thin outline = copy, green = result.
- These rules intentionally improve on the original game code, where the same moments had a visible sliver swap,
  an empty introOffset band and a jump back on turbo/force (hidden there by motion blur).

## Pixi lifecycle rule (bug 20.11: empty reels)
- Exactly ONE Pixi Application per page (`PixiStage` module singleton with deferred destroy). Destroying an
  Application while another one already renders corrupts Pixi 8 shared batch pools -> every frame throws
  "Cannot read properties of null (reading 'geometry')" and only the board backplates stay visible. StrictMode
  double-mount in dev created exactly that race. A hot update of PixiStage reloads the page.
- Renderer fallback: webgl -> webgpu -> canvas (first that starts AND builds the board); `?renderer=` forces one.
- UI sizing (owner 19.11): every px size in styles.css goes through `--fs` (text) or `--sp` (control boxes). Owner asked
  for bigger text, then a bit smaller (19.11): --fs 1.5 / --sp 1.3 from 1440px, 1.35/1.22 below, 1.22/1.12 below 1100px. All
  header controls share --control-h; panel clamp(480px, 44vw, 920px); 2 columns only where they fit. Never add a
  raw px font-size: use calc(Npx * var(--fs)).

## Architecture rules
- `src/engine` must not import React or anything from `src/playground`.
- Every tween / delayedCall / ticker callback goes through a component `Scheduler`
  (`core/Scheduler.ts`), never `gsap.*` directly. Diagnostics and stress tests rely on it.
- Stores hold state only. Mutate them only in actions (`enforceActions: 'always'`).
- In `BaseReelsController.spinAll`, the participants' `resetOnStartSpin` must run in the SAME action as
  `isReelsRotating = true`. Otherwise reels waiting for the intro chain still have
  `stopComplete` from the last spin, and the spin "ends" instantly (bug 19.11).
- `ReelEngine.configure` with a structure change must apply `activeSet` before `rebuild`.
- Symbols are classic fruit-machine art (cherry, lemon, orange, plum, grapes, watermelon, star = special,
  bell, 7, BAR, strawberry, diamond). They are vector-drawn in `symbols/SymbolArt.ts`; no image assets
  (owner 19.11.2026: symbols must be intuitive).
- Textures belong to `SymbolTextureFactory` and are baked once at the largest cell size; `SlotIcon`
  scales its sprite to its own cell. The temporary `Text` is destroyed right after baking.
- Do not copy CustomEase path strings from work games. Curves come from the parametric
  generator (`animation/StopCurve.ts`).

## Verification
- `npm run check` = typecheck + ESLint + Vitest (112 tests: 60 engine, headless engine via `src/engine/__tests__/harness.ts`: ManualClock drives
  `gsap.updateRoot`, FakeTextures replace GPU textures) + production build. CI: `.github/workflows/ci.yml`.
  Pages deploy workflow is manual only (owner decides about publishing).
- ESLint is installed (owner approved 23.11): `npm run lint`, flat config `eslint.config.js`. It is part of `npm run check` and CI. Prettier is not installed.
- Interface tests: `src/playground/__tests__/*.test.tsx` run in jsdom (environmentMatchGlobs). `app.test.tsx` mocks `PixiStage` with a FakeEngine. Add a test there for every new control or shortcut.
- README screenshots: regenerate with a headless Edge CDP script (see the headless screenshot note). The files are in docs/images.
- First-visit UX: welcome dialog (localStorage flag), Demo mode with guided scenarios in `playground/scenarios.ts`.
- Panel structure (owner approved the redesign 19.11, see docs/UX-RESEARCH.md):
  - header: Spin/Force stop, Send result (manual mode only), Reset, ? and the ⋯ menu;
  - right panel: Demo | Settings switch plus search;
  - Settings: 5 sections in `playground/settings/*`, built from `ui/fields.tsx` (NumberField, SwitchField, ChoiceField, SettingsSection with Advanced);
  - every control lives in exactly one place;
  - Debug tools: a bottom drawer (`DebugDrawer.tsx`, key `);
  - field hover → `engine.highlight()`.
- `.layout` is a one-column grid with `minmax(0, 1fr)`: no child may set the page width (mobile overflow).
- Every `auto-fill` grid track uses `minmax(min(100%, N), 1fr)`. Wide tables scroll inside their own box. Verified with
  no horizontal overflow at 311, 375, 1024 and 1600 px wide, with every Advanced open and the drawer open.
- Browser-pane measurements right after a viewport resize can be stale (old widths): reload, then measure.
- No layout jumps (owner 19.11: "the screen jerks while I use the panel"). Verified with a `layout-shift`
  PerformanceObserver: 0 shifts over spin / manual send / slider sweeps / section jumps. Rules:
  - every scroll container (`.panel-body`, `.drawer-body`) is `position: relative`. Absolute helpers (hidden checkboxes,
    sr-only) inside an unpositioned scroller stretched the document to ~3300px, and every scrollIntoView or focus scrolled
    the whole page. On desktop `html, body` are `overflow: hidden`;
  - text that changes with the spin phase never moves neighbours: the status sits right of a flexible hint, the Spin button has
    a min width, and "Send result" stays in the header for the whole manual mode (disabled until the reels wait);
  - `engine.highlight()` is idempotent (same target = no-op) and fades in once. App adds hover intent (160 ms in, 220 ms out);
  - fields marked `rebuild` preview the value while dragging and apply on release (one rebuild per gesture);
  - never show or hide controls next to the one being changed. The "Send result now" block in Settings was removed, because
    it was both a jump and a duplicate of the header button.
- Settings layout: one column of rows, grouped by `FieldGroup` titles inside each section. When the panel is ≥520px wide
  (container query on `.panel-body`), a row is `● name ⓘ | slider/choice | value | ↺` on one line.
- Landing curve: `settings/CurveEditor.tsx`. It is a compact row (thumbnail and summary) that opens an editor:
  - drag handles (land point, bounce peak), with arrow-key support;
  - comparison with the default or another speed curve;
  - two-lane preview at the real stop time, which waits for Play under prefers-reduced-motion.
  The ease comes from `stopCurveEase(name, path)` with its own CustomEase names.
- Show code and Copy link live in `configShare.ts` and `ui/CodeDialog.tsx`:
  - code and links carry only the values that differ from DEFAULT_CONFIG;
  - the link is `#config=<base64url JSON>`. It wins over localStorage on load and is then removed from the address bar.
- Headless screenshots: `msedge --headless=new` over CDP, always with `--mute-audio`. Kill the Edge helpers by the profile
  folder in their command line: `edge.kill()` / taskkill on the launcher leaves a swiftshader process burning CPU (20.11).
  This machine has OS-level reduced motion on, so animated previews need an explicit Play.
- `npx tsc --noEmit -p .` and `npm run build` must pass.
- Dev builds expose `window.__REEL_ENGINE__` for console checks. A deterministic check: replay
  `SeededResultProvider` with the same seed and compare `spin:complete.grid`.
- When the Browser pane is not focused, rAF drops to ~1–2 fps, and when the app window is not shown
  at all rAF stops completely. For automated checks:
  - import gsap from the exact `/.vite/deps/gsap.js?v=…` URL the app uses;
  - call `gsap.ticker.lagSmoothing(0)`;
  - drive `gsap.ticker.tick()` from `setInterval(…, 16)`;
  - replace `window.requestAnimationFrame` with a setTimeout shim for StressRunner.
  This only checks logic. Smoothness must be checked by eye on a visible window.

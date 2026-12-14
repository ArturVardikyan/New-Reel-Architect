# Design decisions

Short records of the decisions that shape the engine: the context, the decision itself, and what it costs.

---

## 1. The strip is a whole number of blocks

**Context.** A spinning reel must show an endless stream of symbols and still land exactly on the server result.

**Decision.** `iconsInReel = blocks × visibleRows`:
- block 0 receives new symbols;
- block 1 is the visible window where the result lands;
- the last block is a copy buffer.

The loop is one container tween with `repeat: -1`. On every repeat, block 0 is copied into the last block, so the
jump back to the start is invisible. The stop writes the result into block 1 and runs one eased tween to `startY`.

**Consequences.**
- No per-symbol movement and no per-frame symbol bookkeeping: the GPU moves one container.
- Loop distance, stop distance and minimum strip length follow from the config, so they are tested as invariants.
- More blocks give a longer stop with more symbols passing by, at the cost of more sprites per reel.

## 2. Store = flags, logic = reactions

**Context.** A spin has many independent conditions: intro finished, response ready, allowed to stop, stop running, force requested.

**Decision.** `ReelStore` keeps each condition as its own MobX flag. Controllers express the rules as reactions:
- **domino:** `inStopAnimation` of reel i → `canStop` of the next reel;
- **intro chain:** `introComplete` of reel i → reel i+1 starts;
- **turbo:** every reel has `canTurboStop` → all stop together;
- **force:** `isForceStop` on the set → every reel switches to `stopTurbo` params.

A readable `phase` is derived only for the inspector.

**Consequences.**
- New behaviour is a new reaction on an existing flag; nothing has to be threaded through call chains.
- The order of mutations matters. Example: participants must drop their old `stopComplete` in the same action
  that starts the set; otherwise the spin "ends" instantly. This case is covered by tests.

## 3. Upper layer = a frame-locked twin, not coordinate conversion

**Context.** Special symbols must be drawn above the board frame while they land, without jumping.

**Decision.** Every reel has an unmasked twin with the same slot layout. The twin receives the same tweens with the
same parameters, so both strips are at the same `y` on every frame. Moving an icon from slot i of the reel to slot
i of the twin then changes only its z-order.

**Consequences.**
- No `toGlobal` / `toLocal` math and no per-frame syncing.
- The twin must start each stop from the reel's exact `y`. The reel stops from inside its own `onRepeat`, after it
  has wrapped, while the twin may not have wrapped yet in the same tick. Before this was fixed, the twin was up to
  a whole loop away. A test now checks the drift on every rendered frame.

## 4. Stop feel lives in a generated CustomEase

**Context.** The landing, the overshoot and the settle should be tunable without code and without chaining tweens.

**Decision.** A parametric generator (land time, overshoot, peak time, entry slope) builds a CustomEase path per
reel and per speed type. The entry slope can be derived from the loop speed, so the stop starts exactly at the loop
velocity.

**Consequences.**
- One tween per stop; the playground can show the curve and the generated path.
- The landing moment (`landAt`) is known, so the squash and the burst fire exactly when a symbol touches its row.

## 5. Every animation belongs to a Scheduler

**Context.** Reset, rebuild or destroy can happen at any moment, including in the middle of a stop.

**Decision.** Components never call `gsap.*` directly. Each one owns a `Scheduler` that creates and tracks its
tweens, delayed calls and ticker callbacks.

**Consequences.**
- Cancelling a component is one call: `killAll()`.
- The number of live animations is a number you can assert on. Tests check that it returns to 0 after spins,
  resets, rebuilds and destroy.

## 6. Live configuration with only one rebuild path

**Context.** A playground is only convincing if every control reacts immediately, also during a spin.

**Decision.** `classify.ts` separates geometry from everything else:
- **geometry** (rows, blocks, sizes, counts, symbol set) rebuilds the object graph; the UI coalesces rebuilds
  while a slider is dragged;
- **timing** is applied live: a looping reel is re-timed and keeps its phase;
- a **speed type** change reaches the running spin;
- a **pending response** is re-planned.

**Consequences.**
- Timing fields inside the per-reel params are read through a getter, never captured at construction.

## 7. Engine independent of React and of the GPU

**Context.** The engine should be reusable and testable without a browser.

**Decision.**
- `src/engine` imports nothing from the UI.
- Results come through a `ResultProvider` interface.
- Symbol textures come through a `SymbolTextureSource` interface.

**Consequences.**
- The headless test suite drives the real engine in Node with a manual GSAP clock and fake textures.
- The React playground is just one client of the public API.

## 8. Clean-room, no assets

All symbols are drawn procedurally at runtime. No code, art, configuration or protocol from any commercial product
is used. The architecture is presented as ideas, and the implementation was written from scratch.

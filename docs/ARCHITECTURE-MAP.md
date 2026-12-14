# Reel architecture → Playground map

Sources: my original `reel.js` (still in this repository's git history) and the way the same
architecture evolved in later production work. No production code is copied: only the ideas move
into the playground, and the implementation is written from scratch.

## 1. Strip = blocks of `visibleRows`
- `iconsInReel = blocks × visibleRows` (typically 9 = 3 × 3; a small reel has 3 = 3 × 1).
- Indexes: `[0 .. V-1]` is the top block (new symbols), `[V .. 2V-1]` is the visible block
  (`visibleIconIndexes`, `offSetStartSymbol = V`), `[2V .. 3V-1]` is the bottom copy block.
- Slots are fixed `iconContainers`; each one holds a `SlotIcon`.
- **Playground:** `visibleRows` (per reel) and `blocks` sliders. `iconsInReel` is derived and shown;
  it cannot be set to an arbitrary value. A debug view shows the strip without the mask, with block labels.

## 2. Loop = one container tween with repeat
- `posStart = startY − rowsH`, `posEnd = startY + rowsH`, `repeat: −1`, linear ease, `duration = speedDuration`.
- `onRepeat`: the block that has just entered from the top is copied into the bottom block, and the rest
  is filled with random symbols. The container jumps back, while the picture stays continuous.
- **Playground:** `speedDuration`, loop/stop divisors for every speed; the `onRepeat` moment is highlighted.

## 3. Stop = result in the visible block + one tween
- On `onRepeat`, if `canStop`: `setResponseSymbols` copies the top block down and writes the result into
  the visible block; then a `posStart → posEndStop (startY)` tween runs with a CustomEase. The bounce
  lives inside the curve.
- Each speed has its own curve (normal / fast / turbo, and separate ones for small reels). The original
  `reel.js` also had one per reel index (the overshoot shrinks towards the last reel).
- Special case `firstLoop`: if the stop arrives during the first loop, the behaviour depends on progress.
- **Playground:** CustomEase generator (land point, overshoot, settle) with a preview, per speed;
  an "overshoot by reel index" switch.

## 4. Store = flags, not an enum
- `ReelStore`: `canStop, responseReady, rotating, introComplete, inLoopAnimation, inStopAnimation,
  stopCalled, stopComplete, firstLoop, isForceStop, canRotate`; computed `canTurboStop`.
- `resetOnStartSpin / resetWhenReelStop / initialReset`.
- **Playground:** the Inspector shows a live flag table for every reel.

## 5. Domino and start = MobX reactions
- `reaction(inStopAnimation[i]) → canStop[i+1]`; `stopAll()` hands `responseData` to every reel
  and `canStop` only to reel 0.
- A reel can stop only when `canStop && responseReady`, on an `onRepeat` boundary.
- Intro chain: `introComplete[i] → startSpin(i+1)` when the intro is on; otherwise all reels start at once.
- **Playground:** a "response delay" slider (the server response is a local timer, there is no network),
  so you can see `responseReady` keeping the reels in the loop.

## 6. Turbo and force stop
- Turbo: a reaction on "every reel has `canTurboStop`" → all reels run `stopAnimation(true)` together.
- Force: `isForceStop` in ReelsStore → a flag on every reel → stop with the `stopTurbo` parameters;
  a repeated force is ignored once the stop has passed 0.8.

## 7. Animation parameter cache
- Base reel parameters → a `[reel][speed] = { intro, loop, stop, stopTurbo }` table.
- **Playground:** the cache table is visible in Settings → Motion → Under the hood and is recalculated when sliders change.

## 8. Upper layer reels
- `UpperLayerReelsController` builds an unmasked twin of every reel in `winContainer` with the same
  `iconContainers` layout and repeats `playLoop / playStop`, so it matches the reel frame by frame.
- During the stop: per-row thresholds (for example `[0.8, 0.6, 0.4]` from top to bottom); a symbol listed in
  `layerChangingSpecialSymbolIconNumbers` moves into the twin slot with the same index.
- Before the next loop everything returns to the reel (stale symbols are cleared first).
- **Playground:** on/off, a threshold per row, switches for which symbols change layer, a debug outline
  of the twin.

## 9. Small reels and ActiveReelsStore
- A cell = a reel with `visibleRows 1`, `iconsInReel 3` and its own curves; buffer symbols are hidden.
- `SmallReelsController`: cascade `inStopAnimation → canStop` of the next **non-fixed** cell;
  `isFixed` means the cell does not spin; the spin ends when every cell is `stopComplete || isFixed`.
- `ActiveReelsStore` routes spin / stop / force to the active set: the main reels
  **or** one or more boards of small reels.
- **Playground:** a "main reels ↔ cell boards" switch, the number of boards, fixed cells.

## 10. Per-reel parameters
- `reelParams[]`: each reel has its own `visibleRows`, `offsetY`, size, `speedDuration` and thresholds
  (3-4-3 asymmetry, diamond).

## 11. Stretch (anticipation)
- Extra loop repeats (`stretchLoopsCount`) on a reel, plus a separate `stopAfterStretch` curve.

## 12. SlotIcon
- States `idle / blur / win / noWin / drop`.
- `changeToActualParent` returns the icon to its own slot.
- Moving to the win layer keeps the same screen position.
- Optimisation: off-screen icons are `renderable = false` at rest.

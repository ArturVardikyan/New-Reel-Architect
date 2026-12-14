# Settings panel: research and redesign

Date: 19.11.2026. Status: implemented 19–20.11.2026 (see section 6).

## 1. What was wrong (heuristic review)

1. **9 tabs in two rows.** One row mixed three different kinds of things:
   - settings (Reels, Motion);
   - features (Upper Layer, Hold Boards);
   - tools (Inspector, Debug, Stress).
2. **Duplicates.** The same control lived in two places:
   - speed: in the header and in Motion;
   - time scale: in Motion and in Debug;
   - active set: in the header and in Hold Boards;
   - "Send response": in the header and in Server.
3. **Engineering jargon without explanation:** `visibleRows`, `blocks`, loop divisor, stop factor, land time, entry slope.
4. **Walls of text** in front of the controls instead of a one-line hint where it is needed.
5. **A two-column grid** put unrelated controls side by side. Rows had different layouts, and the "rebuild" tags were noisy.
6. **Editing a single reel** through chips and an "Apply to all" switch was not obvious.
7. **No link between a control and the stage.** You could not see what a slider changes on the reels.
8. **Observation tools competed with the settings** for the same space. You could not change timing and watch the store flags at the same time.
9. **No sign of what was changed.** No "differs from default" marks and no per-row reset.

## 2. How similar products solve it

| Product | What to take |
|---|---|
| **Leva** (pmndrs) | folders with `collapsed`; conditional display (`render`): a control is shown only when it makes sense; control search (`titleBar.filter`); copying values |
| **Tweakpane** | folders and tabs inside the pane; **monitor bindings** (read-only, with a graph) visually separated from editable ones; state export/import as presets; FPS graph and cubic-bezier in the essentials plugin |
| **lil-gui** | preset `save/load`, `reset()` per folder or for everything, a human name separate from the key (`name()`), `onFinishChange`: history is recorded once, after release |
| **Storybook Controls** | a mode with a description and the default value for every control; conditional display (`if`) |
| **Unreal Details panel** | property search; categories; **"Advanced" inside a category**; a marker and a reset button **only when the value ≠ default**; EditCondition disables dependent properties |
| **Godot / Unity Inspector** | group headers; units on numbers (`suffix:px`); exponential sliders; hints from the field description |
| **Babylon.js Inspector** | kept apart: **Property grid** (editing) · **Debug** (overlays) · **Statistics** · **Tools**; clicking an object in the scene selects it in the panel |
| **Chrome DevTools, Animations** | observation lives in a **bottom drawer** and the page stays in view; playback speed (25 / 10 %) sits in the toolbar |
| **cubic-bezier.com / GSAP Ease Visualizer** | the curve is a compact thumbnail with a value line; a click opens an editor with a preview and a comparison with a preset; live code snippet |
| **Red Blob Games** | the diagram comes first; dragging handles on the diagram and scrubbing numbers beats separate sliders |
| **Nielsen Norman Group** | progressive disclosure no deeper than two levels; few tabs in one row, 1–2 words per tab; if users need most of the content, one scrolling page beats accordions; tooltips only for extra information, and reachable from the keyboard |

Sources are at the end of the document.

## 3. Principles for the playground (by impact)

1. **Group by what the visitor wants to understand, not by code modules.**
2. **Separate "change" from "watch".** Settings go in the right panel; Inspector, Performance and Stress go in a bottom drawer.
3. **Presets first, knobs second.** One click gives a meaningful result.
4. **No more than two levels of disclosure:** a section, and "Advanced (n)" inside it.
5. **Hide or disable what does not apply**, and say why. For example, the stretch settings only apply when stretch is on.
6. **Link the panel and the stage.** Hovering a control highlights what it affects on the stage; clicking a reel selects it in the panel.
7. **Show what is changed.** A dot on a changed value, reset per row, per section and globally.
8. **Search across all settings.**
9. **A one-line hint under a control**, details on hover or focus.
10. **A unit and a plain name on every number:** "Spin pass time, 0.45 s", not `speedDuration 0.45`.
11. **Special editors open from a compact row.** The curve is shown as a thumbnail and opens into an editor on click.
12. **Inside a mode, one scroll with sticky section headers and quick navigation** instead of more tabs.
13. **Copy the config (JSON or link) and show the code.**

## 4. Proposed structure

```
┌───────────────────────────────────────────────┬────────────────────────────────┐
│  Reel Architecture        [Spin ▶] [Slam ■]   │ [ Demo | Settings ]   🔍 search │
│                                               ├────────────────────────────────┤
│                                               │ DEMO (default)                 │
│                 STAGE (reels)                 │  pipeline: Server → Reels →    │
│      hovering a setting highlights the        │         Motion → Upper layer   │
│      reel / block / layer on the stage        │  ▸ 8 scenario cards            │
│                                               │  6 main knobs: speed, slow-mo, │
│                                               │  response delay, anticipation, │
│                                               │  ★ frequency, mode             │
│                                               │                                │
│                                               │ SETTINGS (one scroll)          │
│                                               │  Reels • Motion • Response     │
│                                               │  and anticipation • Upper      │
│                                               │  layer • Boards                │
│                                               │  each: 4–6 main knobs +        │
│                                               │  "Advanced (n)" ▸              │
├───────────────────────────────────────────────┴────────────────────────────────┤
│ ▲ Debug (`)   Inspector · Store flags · Performance · Stress   ← drawer         │
└────────────────────────────────────────────────────────────────────────────────┘
│ Reset all · Copy config · Show code                                             │
```

**Demo mode** (default on the first visit):
- a 3-line pipeline diagram;
- the scenario cards that used to live on the Start here tab;
- 6 main knobs in plain words.

**Settings mode:**
- one scrolling column, 5 sections in pipeline order, sticky headers and section navigation;
- 4–6 main knobs per section, the rest under "Advanced (n)";
- a "changed" dot on the section and a section reset;
- editing one reel: click the reel on the stage, or use a small per-reel table (5 columns) instead of chips.

**Debug drawer** (collapsed; opens with a button or the `` ` `` key):
- tabs Inspector · Store flags · Performance · Stress;
- the stage stays in view, so you can watch the flags while changing settings.

**Header:** only Spin / Slam, Send response (only in manual response mode) and "?". Speed and mode (main reels / boards) move to Demo and Settings, and the duplicates go away.

**Control row anatomy (the same everywhere):**
```
● Spin pass time ⓘ   ────●────   0.45 s   ↺
  How long one pass of the strip takes; lower is faster.      (one-line hint)
```
- `●` means the value differs from the default; `↺` resets it and is shown only then.
- Numbers can be typed or dragged (scrub), and always show a unit.
- The hint is one line; details sit in `ⓘ` on hover or focus.
- Hover or focus highlights on the stage what the slider affects.
- A dependent control is disabled with a reason ("turn on anticipation first").
- A board rebuild is marked with a ⟳ icon in the hint, not with coloured tags in the row.

## 5. Scope and order of work

| Step | What |
|---|---|
| 1 | Skeleton: Demo / Settings modes, Debug drawer, header without duplicates |
| 2 | One row anatomy: "changed" dot, reset, units, hint, number scrub |
| 3 | Regroup 60 controls into 5 sections with "Advanced", plain names |
| 4 | Link to the stage: highlight on hover, pick a reel by clicking it |
| 5 | Settings search, config copy, keyboard pass, mobile width |

The engine does not change; only `src/playground` is reworked.

## Sources

- https://github.com/pmndrs/leva/blob/main/docs/getting-started/configuration.md
- https://tweakpane.github.io/docs/ui-components/
- https://github.com/tweakpane/plugin-essentials
- https://lil-gui.georgealways.com/
- https://storybook.js.org/docs/essentials/controls
- https://dev.epicgames.com/documentation/en-us/unreal-engine/level-editor-details-panel-in-unreal-engine
- https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-uproperties
- https://docs.godotengine.org/en/stable/tutorials/scripting/gdscript/gdscript_exports.html
- https://doc.babylonjs.com/legacy/inspector/
- https://developer.chrome.com/docs/devtools/css/animations
- https://cubic-bezier.com/
- https://gsap.com/docs/v3/Eases/
- https://www.redblobgames.com/making-of/line-drawing/
- https://www.nngroup.com/articles/progressive-disclosure/
- https://www.nngroup.com/articles/tabs-used-right/
- https://www.nngroup.com/articles/accordions-complex-content/
- https://www.nngroup.com/articles/tooltip-guidelines/

## 6. What was done (19–20.11.2026)

Everything in sections 3–5 is implemented:

- **Principles 1–10.** Demo / Settings modes, the bottom Debug drawer, a header without duplicates, one control row layout, subgroups inside sections, Advanced (n), disabled dependent fields with a reason, the link to the stage, search, "changed" dots and resets.
- **Principle 11.** The curve is shown as a compact row. A click opens the editor:
  - points on the chart can be dragged with the mouse or moved with the arrow keys;
  - the curve can be compared with the default or with another speed's curve;
  - a two-lane preview runs at the real stop time.
- **Principle 12.** One scroll with sticky section navigation.
- **Principle 13.** A "Show code" dialog (TypeScript engine setup, changed values, full JSON) and "Copy link" (`#config=…`).
- **Step 5.** Keyboard pass: Tab, Enter, arrows, a focus ring inside segmented controls. Mobile width 311–375 px with no horizontal scroll.

Then, to stop the screen from jumping while the panel is used:
- the page itself no longer scrolls;
- the status and the header no longer push their neighbours;
- the stage highlight no longer flickers;
- fields that rebuild the board apply on release.

A `layout-shift` measurement over a full panel session: 0 shifts.

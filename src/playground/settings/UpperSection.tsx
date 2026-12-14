import { MAX_ROWS, SYMBOL_LIBRARY } from '@engine/index';
import { Block, NumberField, SettingsSection, SwitchField } from '../ui/fields';
import { D, differs, patchAllReels, type SettingsProps } from './common';

const ROW_NAMES = ['Top row', 'Row 2', 'Row 3', 'Row 4', 'Row 5', 'Row 6'];

export function UpperSection({ config, update }: SettingsProps) {
  const u = config.upperLayer;
  const first = config.structure.main.reels[0];
  const maxRows = Math.max(...config.structure.main.reels.slice(0, config.structure.main.reelCount).map((r) => r.visibleRows));
  const symbols = SYMBOL_LIBRARY.slice(0, config.structure.symbolCount);
  const modified =
    differs(u, D.upperLayer) ||
    config.debug.showUpperTwins !== D.debug.showUpperTwins ||
    differs(first.layerThresholds, D.structure.main.reels[0].layerThresholds);
  const off = u.enabled ? null : 'Turn on Upper layer to use this.';

  const toggleSymbol = (id: number, on: boolean) => {
    const set = new Set(u.layerChangingSymbols);
    if (on) set.add(id);
    else set.delete(id);
    update({ upperLayer: { layerChangingSymbols: [...set].sort((a, b) => a - b) } });
  };
  const setThreshold = (row: number, value: number) => {
    const thresholds = [...first.layerThresholds];
    thresholds[row] = value;
    update(patchAllReels(config, { layerThresholds: thresholds }));
  };

  return (
    <SettingsSection
      id="upper"
      title="Upper layer"
      summary="Chosen symbols jump above the reel frame while they land, without moving on screen."
      modified={modified}
      onReset={() =>
        update({ upperLayer: D.upperLayer, debug: { showUpperTwins: D.debug.showUpperTwins }, ...patchAllReels(config, { layerThresholds: D.structure.main.reels[0].layerThresholds }) })
      }
      target={{ kind: 'upper' }}
      advancedCount={maxRows}
      advanced={
        <>
          <p className="field-help advanced-intro">When each row hands its symbol to the upper layer, as a share of the landing time. Rows that land last need a later moment.</p>
          {Array.from({ length: Math.min(maxRows, MAX_ROWS) }, (_, row) => (
            <NumberField
              key={row}
              label={`${ROW_NAMES[row]} moves up at`}
              keywords="threshold progress per row layerThresholds"
              value={first.layerThresholds[row] ?? first.layerThresholds[first.layerThresholds.length - 1] ?? 0.8}
              defaultValue={D.structure.main.reels[0].layerThresholds[row] ?? 0.8}
              min={0}
              max={1}
              step={0.05}
              disabledReason={off}
              onChange={(v) => setThreshold(row, v)}
              target={{ kind: 'upper' }}
            />
          ))}
        </>
      }
    >
      <SwitchField
        label="Upper layer"
        keywords="twin enabled"
        info="Every reel has an unmasked twin above the frame with the same slots, running the same tweens on the same frame. A landing symbol moves to the twin slot with the same index, so only its drawing order changes."
        value={u.enabled}
        defaultValue={D.upperLayer.enabled}
        onChange={(enabled) => update({ upperLayer: { enabled } })}
        target={{ kind: 'upper' }}
      />
      <SwitchField
        label="Show the twin outlines"
        keywords="debug twin outline"
        help="Pink frames mark the layer above the reels."
        value={config.debug.showUpperTwins}
        defaultValue={D.debug.showUpperTwins}
        onChange={(showUpperTwins) => update({ debug: { showUpperTwins } })}
        target={{ kind: 'upper' }}
      />
      <Block keywords="symbols that jump layer changing star">
        <div className="block-title">Symbols that jump above the frame</div>
        <div className="symbol-grid" role="group" aria-label="Symbols that jump above the frame">
          {symbols.map((s) => {
            const on = u.layerChangingSymbols.includes(s.id);
            return (
              <label key={s.id} className={`symbol-chip${on ? ' on' : ''}`} title={s.name}>
                <input type="checkbox" checked={on} disabled={!u.enabled} onChange={(e) => toggleSymbol(s.id, e.target.checked)} />
                <span aria-hidden>{s.glyph}</span>
                <span className="sr-only">{s.name}</span>
              </label>
            );
          })}
        </div>
      </Block>
    </SettingsSection>
  );
}

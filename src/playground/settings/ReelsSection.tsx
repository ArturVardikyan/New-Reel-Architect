import { MAX_BLOCKS, MAX_REELS, MAX_ROWS, MAX_SYMBOLS, MIN_BLOCKS, iconsInReel, type VerticalAlign } from '@engine/index';
import { Block, ChoiceField, NumberField, SettingsSection, FieldGroup } from '../ui/fields';
import { D, differs, patchAllReels, patchReel, uniformValue, type SettingsProps } from './common';

interface Preset {
  readonly name: string;
  readonly rows: readonly number[];
  readonly blocks: number;
}

const PRESETS: readonly Preset[] = [
  { name: 'Classic 5×3', rows: [3, 3, 3, 3, 3], blocks: 3 },
  { name: '3×3', rows: [3, 3, 3], blocks: 3 },
  { name: '3-4-3', rows: [3, 4, 3], blocks: 3 },
  { name: 'Pyramid 3-4-5-4-3', rows: [3, 4, 5, 4, 3], blocks: 3 },
  { name: '5×4, long strip', rows: [4, 4, 4, 4, 4], blocks: 4 },
  { name: '6×5, longest strip', rows: [5, 5, 5, 5, 5, 5], blocks: 5 },
];

export function ReelsSection({ config, update, selectedReel, selectReel }: SettingsProps) {
  const main = config.structure.main;
  const first = main.reels[0];
  const reels = main.reels.slice(0, main.reelCount);
  const mixedRows = !uniformValue(config, 'visibleRows');
  const mixedBlocks = !uniformValue(config, 'blocks');
  const modified =
    differs({ ...main, reels: main.reels.map((r) => ({ ...r, speedDuration: 0, layerThresholds: [] })) }, { ...D.structure.main, reels: D.structure.main.reels.map((r) => ({ ...r, speedDuration: 0, layerThresholds: [] })) }) ||
    config.structure.symbolCount !== D.structure.symbolCount;

  const applyPreset = (p: Preset) =>
    update({
      activeSet: 'main',
      structure: { main: { reelCount: p.rows.length, reels: main.reels.map((r, i) => ({ ...r, visibleRows: p.rows[i] ?? p.rows[p.rows.length - 1], blocks: p.blocks })) } },
    });

  return (
    <SettingsSection
      id="reels"
      title="Reels"
      summary="How many reels, how many rows each shows, and how long the hidden strip behind the window is."
      modified={modified}
      onReset={() => update({ structure: { main: D.structure.main, symbolCount: D.structure.symbolCount } })}
      target={{ kind: 'reels' }}
      advancedCount={5}
      advancedOpen={selectedReel !== null}
      advanced={
        <>
          <FieldGroup title="Size and spacing">
            <NumberField
              label="Gap between reels"
              value={main.reelSpacing}
              defaultValue={D.structure.main.reelSpacing}
              min={0}
              max={40}
              step={1}
              unit="px"
              rebuild
              onChange={(reelSpacing) => update({ structure: { main: { reelSpacing } } })}
              target={{ kind: 'reels' }}
            />
            <ChoiceField<VerticalAlign>
              label="Align reels of different height"
              help="Only matters when reels show a different number of rows."
              keywords="offsetY vertical align"
              value={main.align}
              defaultValue={D.structure.main.align}
              options={[
                { value: 'top', label: 'Top' },
                { value: 'center', label: 'Center' },
                { value: 'bottom', label: 'Bottom' },
                { value: 'manual', label: 'Manual' },
              ]}
              rebuild
              onChange={(align) => update({ structure: { main: { align } } })}
              target={{ kind: 'reels' }}
            />
            <NumberField
              label="Symbol width"
              keywords="icon width"
              value={first.iconWidth}
              defaultValue={D.structure.main.reels[0].iconWidth}
              min={60}
              max={180}
              step={4}
              unit="px"
              rebuild
              onChange={(iconWidth) => update(patchAllReels(config, { iconWidth }))}
              target={{ kind: 'reels' }}
            />
            <NumberField
              label="Symbol height"
              keywords="icon height"
              value={first.iconHeight}
              defaultValue={D.structure.main.reels[0].iconHeight}
              min={60}
              max={180}
              step={4}
              unit="px"
              rebuild
              onChange={(iconHeight) => update(patchAllReels(config, { iconHeight }))}
              target={{ kind: 'reels' }}
            />
          </FieldGroup>
          <FieldGroup title="Each reel">
            <Block keywords="per reel table rows strip loop time offset each reel individual" className="per-reel">
              <div className="block-title">
                Per-reel overrides <span className="muted">click a reel on the stage to select it</span>
              </div>
              <div className="per-reel-scroll">
                <table className="per-reel-table">
                  <thead>
                    <tr>
                      <th scope="col">Reel</th>
                      {reels.map((_, i) => (
                        <th key={i} scope="col" className={i === selectedReel ? 'selected' : ''}>
                          <button type="button" className="reel-pick" aria-pressed={i === selectedReel} onClick={() => selectReel(i === selectedReel ? null : i)}>
                            {i + 1}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ['Rows', 'visibleRows', 1, MAX_ROWS, 1],
                        ['Strip blocks', 'blocks', MIN_BLOCKS, MAX_BLOCKS, 1],
                        ['Loop time, s', 'speedDuration', 0.15, 1.5, 0.05],
                        ...(main.align === 'manual' ? ([['Offset, px', 'offsetY', -200, 200, 2]] as const) : []),
                      ] as const
                    ).map(([name, key, min, max, step]) => (
                      <tr key={key}>
                        <th scope="row">{name}</th>
                        {reels.map((r, i) => (
                          <td key={i} className={i === selectedReel ? 'selected' : ''}>
                            <input
                              className="cell-input"
                              type="number"
                              aria-label={`Reel ${i + 1} ${name}`}
                              min={min}
                              max={max}
                              step={step}
                              value={r[key]}
                              onFocus={() => selectReel(i)}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                if (Number.isFinite(n)) update(patchReel(config, i, { [key]: Math.min(max, Math.max(min, n)) }));
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Block>
          </FieldGroup>
        </>
      }
    >
      <FieldGroup title="Board shape">
        <Block keywords="layout preset classic pyramid 3x3 5x3 board shape">
          <div className="block-title">Layout</div>
          <div className="preset-grid">
            {PRESETS.map((p) => (
              <button key={p.name} type="button" className="preset" onClick={() => applyPreset(p)}>
                {p.name}
              </button>
            ))}
          </div>
        </Block>
        <NumberField
          label="Reels"
          keywords="reel count"
          value={main.reelCount}
          defaultValue={D.structure.main.reelCount}
          min={1}
          max={MAX_REELS}
          step={1}
          rebuild
          onChange={(reelCount) => update({ structure: { main: { reelCount } } })}
          target={{ kind: 'reels' }}
        />
        <NumberField
          label="Visible rows"
          keywords="visibleRows rows height window"
          help={mixedRows ? 'Reels differ (see Advanced → Per-reel). Changing this sets every reel.' : 'Symbols each reel shows in its window.'}
          value={first.visibleRows}
          defaultValue={D.structure.main.reels[0].visibleRows}
          min={1}
          max={MAX_ROWS}
          step={1}
          rebuild
          onChange={(visibleRows) => update(patchAllReels(config, { visibleRows }))}
          target={{ kind: 'reels' }}
        />
      </FieldGroup>
      <FieldGroup title="Strip">
        <NumberField
          label="Strip length"
          keywords="blocks iconsInReel strip copy buffer"
          unit="blocks"
          info="The strip behind the window is always a whole number of blocks, each the size of the window: block A gets new symbols, block B is the window, the last block is a copy of A. Turn on Demo → See inside the strip to watch it."
          help={
            mixedBlocks
              ? 'Reels differ (see Advanced → Per-reel). Changing this sets every reel.'
              : `${iconsInReel(first)} symbols per reel = ${first.blocks} blocks × ${first.visibleRows} rows.`
          }
          value={first.blocks}
          defaultValue={D.structure.main.reels[0].blocks}
          min={MIN_BLOCKS}
          max={MAX_BLOCKS}
          step={1}
          rebuild
          onChange={(blocks) => update(patchAllReels(config, { blocks }))}
          target={{ kind: 'reels' }}
        />
        <NumberField
          label="Different symbols"
          keywords="symbol count set fruits"
          help="How many symbol types the random results use."
          value={config.structure.symbolCount}
          defaultValue={D.structure.symbolCount}
          min={3}
          max={MAX_SYMBOLS}
          step={1}
          rebuild
          onChange={(symbolCount) => update({ structure: { symbolCount } })}
          target={{ kind: 'reels' }}
        />
      </FieldGroup>
    </SettingsSection>
  );
}

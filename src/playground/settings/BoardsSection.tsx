import { MAX_BLOCKS, MAX_BOARDS, MIN_BLOCKS, iconsInReel, type ActiveSet } from '@engine/index';
import { Block, ChoiceField, NumberField, SettingsSection, SwitchField, FieldGroup } from '../ui/fields';
import { D, differs, type SettingsProps } from './common';

export function BoardsSection({ config, update, engine }: SettingsProps) {
  const small = config.structure.small;
  const cell = small.cell;
  const modified = differs(small, D.structure.small) || differs(config.small, D.small) || config.activeSet !== D.activeSet;
  const off = config.activeSet === 'boards' ? null : 'Switch “Play on” to Hold boards to see this.';

  return (
    <SettingsSection
      id="boards"
      title="Hold boards"
      summary="A grid where every cell is its own one-row reel. Cells that land ⭐ stay and skip later spins."
      modified={modified}
      onReset={() => update({ activeSet: D.activeSet, structure: { small: D.structure.small }, small: D.small })}
      target={{ kind: 'boards' }}
      advancedCount={4}
      advanced={
        <>
          <NumberField
            label="Cell size"
            keywords="cell icon size"
            value={cell.iconWidth}
            defaultValue={D.structure.small.cell.iconWidth}
            min={60}
            max={160}
            step={4}
            unit="px"
            rebuild
            onChange={(size) => update({ structure: { small: { cell: { ...cell, iconWidth: size, iconHeight: size } } } })}
            target={{ kind: 'boards' }}
          />
          <NumberField
            label="Gap between cells"
            keywords="cell spacing"
            value={small.cellSpacing}
            defaultValue={D.structure.small.cellSpacing}
            min={0}
            max={24}
            step={1}
            unit="px"
            rebuild
            onChange={(cellSpacing) => update({ structure: { small: { cellSpacing } } })}
            target={{ kind: 'boards' }}
          />
          <NumberField
            label="Cell strip length"
            keywords="cell blocks"
            unit="blocks"
            help={`${iconsInReel(cell)} symbols per cell = ${cell.blocks} blocks × 1 row.`}
            value={cell.blocks}
            defaultValue={D.structure.small.cell.blocks}
            min={MIN_BLOCKS}
            max={MAX_BLOCKS}
            step={1}
            rebuild
            onChange={(blocks) => update({ structure: { small: { cell: { ...cell, blocks } } } })}
            target={{ kind: 'boards' }}
          />
          <NumberField
            label="Cell loop time"
            keywords="cell speedDuration"
            value={cell.speedDuration}
            defaultValue={D.structure.small.cell.speedDuration}
            min={0.1}
            max={1}
            step={0.05}
            unit="s"
            onChange={(speedDuration) => update({ structure: { small: { cell: { ...cell, speedDuration } } } })}
            target={{ kind: 'boards' }}
          />
        </>
      }
    >
      <FieldGroup title="Boards">
        <ChoiceField<ActiveSet>
          label="Play on"
          keywords="active set main reels boards"
          help="Spin, result and force stop go to the chosen set."
          value={config.activeSet}
          defaultValue={D.activeSet}
          options={[
            { value: 'main', label: 'Main reels' },
            { value: 'boards', label: 'Hold boards' },
          ]}
          onChange={(activeSet) => update({ activeSet })}
        />
        <NumberField
          label="Boards"
          value={small.boards}
          defaultValue={D.structure.small.boards}
          min={1}
          max={MAX_BOARDS}
          step={1}
          rebuild
          onChange={(boards) => update({ structure: { small: { boards } } })}
          target={{ kind: 'boards' }}
        />
        <NumberField
          label="Columns"
          value={small.columns}
          defaultValue={D.structure.small.columns}
          min={1}
          max={7}
          step={1}
          rebuild
          onChange={(columns) => update({ structure: { small: { columns } } })}
          target={{ kind: 'boards' }}
        />
        <NumberField
          label="Rows"
          value={small.rows}
          defaultValue={D.structure.small.rows}
          min={1}
          max={6}
          step={1}
          rebuild
          onChange={(rows) => update({ structure: { small: { rows } } })}
          target={{ kind: 'boards' }}
        />
      </FieldGroup>
      <FieldGroup title="Holding cells">
        <SwitchField
          label="Keep cells that land ⭐"
          keywords="fix on special hold"
          help="You can also click a cell on the stage to keep or release it."
          value={config.small.fixOnSpecial}
          defaultValue={D.small.fixOnSpecial}
          onChange={(fixOnSpecial) => update({ small: { fixOnSpecial } })}
          target={{ kind: 'boards' }}
        />
        <Block keywords="release fixed cells kept">
          <button type="button" className="chip-button" disabled={Boolean(off)} title={off ?? undefined} onClick={() => engine?.releaseFixed()}>
            Release all kept cells
          </button>
        </Block>
      </FieldGroup>
    </SettingsSection>
  );
}

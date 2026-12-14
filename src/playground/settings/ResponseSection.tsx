import { NumberField, SettingsSection, SwitchField, FieldGroup } from '../ui/fields';
import { D, differs, type SettingsProps } from './common';

export function ResponseSection({ config, update }: SettingsProps) {
  const r = config.response;
  const s = config.stretch;
  const modified = differs(r, D.response) || differs(s, D.stretch);
  const stretchOff = s.enabled ? null : 'Turn on Anticipation to use this.';

  return (
    <SettingsSection
      id="response"
      title="Result & anticipation"
      summary="Reels keep spinning until the result arrives. A local timer plays the server; nothing goes over the network."
      modified={modified}
      onReset={() => update({ response: D.response, stretch: D.stretch })}
      target={{ kind: 'reels' }}
      advancedCount={1}
      advanced={
        <NumberField
          label="Random seed"
          keywords="seed rng deterministic"
          help="The same seed always produces the same sequence of results."
          value={r.seed % 1000}
          defaultValue={D.response.seed % 1000}
          min={0}
          max={999}
          step={1}
          onChange={(v) => update({ response: { seed: 20261000 + v } })}
        />
      }
    >
      <FieldGroup title="When the result arrives">
        <NumberField
          label="Result arrives after"
          keywords="response delay latency server"
          help="Changing it while waiting re-plans the pending result."
          value={r.delayMs}
          defaultValue={D.response.delayMs}
          min={0}
          max={3000}
          step={50}
          unit="ms"
          onChange={(delayMs) => update({ response: { delayMs } })}
          target={{ kind: 'reels' }}
        />
        <SwitchField
          label="Send the result by hand"
          keywords="manual response"
          help="Reels loop until you press Send result in the top bar."
          value={r.manual}
          defaultValue={D.response.manual}
          onChange={(manual) => update({ response: { manual } })}
        />
      </FieldGroup>
      <FieldGroup title="Anticipation">
        <NumberField
          label="Star frequency"
          keywords="special symbol boost"
          help="How often ⭐ appears in results (1 = normal)."
          value={r.specialBoost}
          defaultValue={D.response.specialBoost}
          min={0}
          max={8}
          step={0.25}
          unit="×"
          onChange={(specialBoost) => update({ response: { specialBoost } })}
        />
        <SwitchField
          label="Anticipation"
          keywords="stretch tension glow"
          help="Reels after enough ⭐ spin longer, glow, and land softer."
          value={s.enabled}
          defaultValue={D.stretch.enabled}
          onChange={(enabled) => update({ stretch: { enabled } })}
          target={{ kind: 'reels' }}
        />
        <NumberField
          label="Stars needed"
          keywords="stretch trigger"
          help="⭐ already on earlier reels before a reel starts anticipating."
          value={s.triggerCount}
          defaultValue={D.stretch.triggerCount}
          min={1}
          max={6}
          step={1}
          disabledReason={stretchOff}
          onChange={(triggerCount) => update({ stretch: { triggerCount } })}
        />
        <NumberField
          label="Extra loops"
          keywords="stretch loops repeats"
          help="How many more strip passes an anticipating reel makes."
          value={s.loops}
          defaultValue={D.stretch.loops}
          min={1}
          max={12}
          step={1}
          disabledReason={stretchOff}
          onChange={(loops) => update({ stretch: { loops } })}
        />
      </FieldGroup>
    </SettingsSection>
  );
}

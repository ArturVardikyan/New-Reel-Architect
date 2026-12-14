import { SCENARIOS, type Scenario } from '../scenarios';
import { ChoiceField, NumberField, SwitchField } from '../ui/fields';
import { D, type SettingsProps } from '../settings/common';

interface DemoPanelProps extends SettingsProps {
  readonly activeScenario: string | null;
  readonly onRun: (scenario: Scenario) => void;
  readonly onOpenSettings: () => void;
}

const PIPELINE = [
  { title: 'Result', text: 'arrives from a local “server” timer' },
  { title: 'Reels', text: 'loop a strip of symbol blocks' },
  { title: 'Motion', text: 'domino stop with one eased tween' },
  { title: 'Upper layer', text: 'special symbols jump above the frame' },
];

/** First-visit view: what this is, guided demos, and the handful of controls that matter most. */
export function DemoPanel({ config, update, activeScenario, onRun, onOpenSettings }: DemoPanelProps) {
  const t = config.timing;
  return (
    <div className="demo">
      <section className="demo-intro" aria-labelledby="demo-title">
        <h2 id="demo-title">A slot reel engine you can take apart</h2>
        <p>No bets and no wins: only the mechanics of how reels spin, wait for a result and land.</p>
        <ol className="pipeline" aria-label="How one spin flows">
          {PIPELINE.map((p, i) => (
            <li key={p.title}>
              <span className="pipeline-step">{i + 1}</span>
              <span>
                <b>{p.title}</b> {p.text}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="demos-title">
        <h3 className="demo-heading" id="demos-title">
          Guided demos
        </h3>
        <ul className="scenario-list">
          {SCENARIOS.map((s, i) => {
            const active = s.id === activeScenario;
            return (
              <li key={s.id} className={`scenario${active ? ' active' : ''}`}>
                <div className="scenario-head">
                  <span className="scenario-num" aria-hidden>
                    {i + 1}
                  </span>
                  <h4>{s.title}</h4>
                  <button type="button" className={active ? '' : 'primary'} onClick={() => onRun(s)}>
                    {active ? 'Again' : 'Show me'}
                  </button>
                </div>
                <p>{s.what}</p>
                {active && (
                  <div className="scenario-detail">
                    <span className="scenario-label">Watch for</span>
                    <ul>
                      {s.watch.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                    <span className="scenario-label">Go deeper</span>
                    <p>{s.tweak}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="quick" aria-labelledby="quick-title">
        <h3 className="demo-heading" id="quick-title">
          Quick controls
        </h3>
        <div className="field-list">
          <ChoiceField
            label="Speed"
            value={t.speedType}
            defaultValue={D.timing.speedType}
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'fast', label: 'Fast' },
              { value: 'turbo', label: 'Turbo' },
            ]}
            onChange={(speedType) => update({ timing: { speedType } })}
            target={{ kind: 'reels' }}
          />
          <NumberField
            label="Slow motion"
            help="Slows everything down so you can follow it."
            value={t.timeScale}
            defaultValue={D.timing.timeScale}
            min={0.1}
            max={2}
            step={0.05}
            unit="×"
            onChange={(timeScale) => update({ timing: { timeScale } })}
          />
          <SwitchField
            label="See inside the strip"
            help="Removes the mask: blocks, slot names and every symbol swap become visible."
            value={config.debug.showStrip}
            defaultValue={D.debug.showStrip}
            onChange={(showStrip) => update({ debug: { showStrip } })}
            target={{ kind: 'reels' }}
          />
          <NumberField
            label="Result arrives after"
            value={config.response.delayMs}
            defaultValue={D.response.delayMs}
            min={0}
            max={3000}
            step={50}
            unit="ms"
            onChange={(delayMs) => update({ response: { delayMs } })}
          />
          <NumberField
            label="Star frequency"
            value={config.response.specialBoost}
            defaultValue={D.response.specialBoost}
            min={0}
            max={8}
            step={0.25}
            unit="×"
            onChange={(specialBoost) => update({ response: { specialBoost } })}
          />
          <ChoiceField
            label="Play on"
            value={config.activeSet}
            defaultValue={D.activeSet}
            options={[
              { value: 'main', label: 'Main reels' },
              { value: 'boards', label: 'Hold boards' },
            ]}
            onChange={(activeSet) => update({ activeSet })}
          />
        </div>
        <button type="button" className="chip-button wide" onClick={onOpenSettings}>
          All settings →
        </button>
      </section>
    </div>
  );
}

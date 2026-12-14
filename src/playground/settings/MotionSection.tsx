import { useState } from 'react';
import { type CurveKey, type ReelEngine, type SpeedType, type StopCurveParams } from '@engine/index';
import { CurveEditor } from './CurveEditor';
import { Block, ChoiceField, NumberField, SettingsSection, SwitchField, FieldGroup } from '../ui/fields';
import { D, differs, patchAllReels, uniformValue, type SettingsProps } from './common';

const SPEEDS: readonly { value: SpeedType; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'fast', label: 'Fast' },
  { value: 'turbo', label: 'Turbo' },
];

function CacheTable({ engine, speed }: { engine: ReelEngine | null; speed: SpeedType }) {
  const [reel, setReel] = useState('M0');
  const cache = engine?.animationCache(reel);
  const labels = engine?.inspect().map((u) => u.label) ?? [];
  if (!cache) return null;
  const p = cache[speed];
  const rows: [string, string][] = [
    ['Wind-up end / time', `${p.intro.posEndIntro.toFixed(0)} px / ${p.intro.duration.toFixed(2)} s`],
    ['Loop from → to', `${p.loop.posStart.toFixed(0)} → ${p.loop.posEnd.toFixed(0)} px`],
    ['One loop pass', `${p.loop.duration.toFixed(3)} s`],
    ['Stop from → to', `${p.stop.posStart.toFixed(0)} → ${p.stop.posEndStop.toFixed(0)} px`],
    ['Stop time / curve', `${p.stop.duration.toFixed(3)} s / ${p.stop.ease}`],
    ['Turbo/force stop', `${p.stopTurbo.duration.toFixed(3)} s`],
    ['Stop after anticipation', `${p.stopStretch.duration.toFixed(3)} s`],
  ];
  return (
    <>
      <label className="inline-select">
        Reel
        <select value={reel} onChange={(e) => setReel(e.target.value)}>
          {labels.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <table className="report">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function MotionSection({ config, update, engine }: SettingsProps) {
  const t = config.timing;
  const speed = t.speedType;
  const curveKey: CurveKey = speed;
  const curve = t.curves.byKey[curveKey];
  const defCurve = D.timing.curves.byKey[curveKey];
  const first = config.structure.main.reels[0];
  const setCurve = (patch: Partial<StopCurveParams>) => update({ timing: { curves: { byKey: { [curveKey]: patch } } } });
  const f = t.speedFactors[speed];
  const df = D.timing.speedFactors[speed];
  const sf = t.smallSpeedFactors[speed];
  const dsf = D.timing.smallSpeedFactors[speed];
  const modified =
    differs(t, D.timing) || differs(config.structure.main.reels.map((r) => r.speedDuration), D.structure.main.reels.map((r) => r.speedDuration));

  return (
    <SettingsSection
      id="motion"
      title="Motion"
      summary="How fast the reels spin, how they start, and how they land on the result."
      modified={modified}
      onReset={() => update({ timing: D.timing, ...patchAllReels(config, { speedDuration: D.structure.main.reels[0].speedDuration }) })}
      target={{ kind: 'reels' }}
      advancedCount={11}
      advanced={
        <>
          <FieldGroup title="Speed factors">
            <NumberField
              label={`Loop speed-up (${speed})`}
              keywords="loop divisor speed factor"
              help="One loop pass = loop time ÷ this value."
              value={f.loopDivisor}
              defaultValue={df.loopDivisor}
              min={0.5}
              max={4}
              step={0.1}
              unit="×"
              onChange={(loopDivisor) => update({ timing: { speedFactors: { [speed]: { loopDivisor } } } })}
              target={{ kind: 'reels' }}
            />
            <NumberField
              label={`Landing length (${speed})`}
              keywords="stop factor stop duration"
              help="Landing time = loop time × this value."
              value={f.stopFactor}
              defaultValue={df.stopFactor}
              min={0.2}
              max={3}
              step={0.05}
              unit="×"
              onChange={(stopFactor) => update({ timing: { speedFactors: { [speed]: { stopFactor } } } })}
              target={{ kind: 'reels' }}
            />
          </FieldGroup>
          <FieldGroup title="Wind-up">
            <NumberField
              label="Wind-up time"
              keywords="intro duration"
              value={t.intro.duration}
              defaultValue={D.timing.intro.duration}
              min={0.02}
              max={0.5}
              step={0.01}
              unit="s"
              disabledReason={t.intro.enabled ? null : 'Turn on Wind-up to use this.'}
              onChange={(duration) => update({ timing: { intro: { duration } } })}
              target={{ kind: 'reels' }}
            />
            <NumberField
              label="Wind-up distance"
              keywords="intro distance pull back"
              value={t.intro.distance}
              defaultValue={D.timing.intro.distance}
              min={0.05}
              max={0.8}
              step={0.05}
              unit="symbol"
              disabledReason={t.intro.enabled ? null : 'Turn on Wind-up to use this.'}
              onChange={(distance) => update({ timing: { intro: { distance } } })}
              target={{ kind: 'reels' }}
            />
          </FieldGroup>
          <FieldGroup title="Landing">
            <SwitchField
              label="Start the landing at loop speed"
              keywords="match loop speed entry slope velocity"
              help="Removes the speed jump between spinning and landing."
              value={t.curves.matchLoopSpeed}
              defaultValue={D.timing.curves.matchLoopSpeed}
              onChange={(matchLoopSpeed) => update({ timing: { curves: { matchLoopSpeed } } })}
            />
            <NumberField
              label="Landing start speed"
              keywords="entry slope"
              value={curve.entrySlope}
              defaultValue={defCurve.entrySlope}
              min={0.2}
              max={5}
              step={0.05}
              unit="×"
              disabledReason={t.curves.matchLoopSpeed ? 'Calculated automatically while “Start the landing at loop speed” is on.' : null}
              onChange={(entrySlope) => setCurve({ entrySlope })}
            />
            <NumberField
              label="Less bounce on later reels"
              keywords="overshoot decay by reel index"
              help="0 = every reel bounces the same; 1 = the last reel does not bounce."
              value={t.curves.overshootDecayByReel}
              defaultValue={D.timing.curves.overshootDecayByReel}
              min={0}
              max={1}
              step={0.05}
              onChange={(overshootDecayByReel) => update({ timing: { curves: { overshootDecayByReel } } })}
              target={{ kind: 'reels' }}
            />
            <SwitchField
              label="Squash symbols on landing"
              keywords="drop land"
              value={t.dropOnLand}
              defaultValue={D.timing.dropOnLand}
              onChange={(dropOnLand) => update({ timing: { dropOnLand } })}
              target={{ kind: 'reels' }}
            />
          </FieldGroup>
          <FieldGroup title="Hold cells">
            <NumberField
              label="Hold cells: loop speed-up"
              keywords="small reels loop divisor"
              value={sf.loopDivisor}
              defaultValue={dsf.loopDivisor}
              min={0.5}
              max={4}
              step={0.1}
              unit="×"
              onChange={(loopDivisor) => update({ timing: { smallSpeedFactors: { [speed]: { loopDivisor } } } })}
              target={{ kind: 'boards' }}
            />
            <NumberField
              label="Hold cells: landing length"
              keywords="small reels stop factor"
              value={sf.stopFactor}
              defaultValue={dsf.stopFactor}
              min={0.2}
              max={3}
              step={0.05}
              unit="×"
              onChange={(stopFactor) => update({ timing: { smallSpeedFactors: { [speed]: { stopFactor } } } })}
              target={{ kind: 'boards' }}
            />
          </FieldGroup>
          <FieldGroup title="Under the hood">
            <Block keywords="animation params cache table positions durations">
              <div className="block-title">Precomputed tween values</div>
              <p className="field-help">Built once per reel and speed; the controller only looks them up during a spin.</p>
              <CacheTable engine={engine} speed={speed} />
            </Block>
          </FieldGroup>
        </>
      }
    >
      <FieldGroup title="Speed">
        <ChoiceField
          label="Speed"
          keywords="speed type turbo fast standard"
          help="Turbo stops every reel on the same frame."
          value={speed}
          defaultValue={D.timing.speedType}
          options={SPEEDS}
          onChange={(speedType) => update({ timing: { speedType } })}
          target={{ kind: 'reels' }}
        />
        <NumberField
          label="Loop time"
          keywords="speedDuration spin speed"
          help={uniformValue(config, 'speedDuration') ? 'One pass of the strip at standard speed. Lower = faster.' : 'Reels differ (Reels → Per-reel). Changing this sets every reel.'}
          value={first.speedDuration}
          defaultValue={D.structure.main.reels[0].speedDuration}
          min={0.15}
          max={1.5}
          step={0.05}
          unit="s"
          onChange={(speedDuration) => update(patchAllReels(config, { speedDuration }))}
          target={{ kind: 'reels' }}
        />
        <NumberField
          label="Slow motion"
          keywords="time scale"
          help="Slows every animation down so you can follow it."
          value={t.timeScale}
          defaultValue={D.timing.timeScale}
          min={0.1}
          max={2}
          step={0.05}
          unit="×"
          onChange={(timeScale) => update({ timing: { timeScale } })}
        />
      </FieldGroup>
      <FieldGroup title="Start and landing">
        <SwitchField
          label="Wind-up before spinning"
          keywords="intro chain"
          help="Each reel pulls back slightly, and the next reel starts when the previous one finishes."
          value={t.intro.enabled}
          defaultValue={D.timing.intro.enabled}
          onChange={(enabled) => update({ timing: { intro: { enabled } } })}
          target={{ kind: 'reels' }}
        />
        <CurveEditor
          curveKey={curveKey}
          params={curve}
          defaults={defCurve}
          all={t.curves.byKey}
          durationSec={engine?.animationCache('M0')?.[speed].stop.duration ?? 0.5}
          onChange={setCurve}
        />
      </FieldGroup>
    </SettingsSection>
  );
}

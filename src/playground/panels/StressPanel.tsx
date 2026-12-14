import { useEffect, useRef, useState } from 'react';
import { StressRunner, type StressReport, type StressScenario } from '@engine/index';
import { Section, Select, Slider } from '../ui/controls';
import type { PanelProps } from './types';

const SCENARIOS: readonly StressScenario[] = ['rapid-spin', 'force-stop', 'reset-mid-spin', 'destroy-recreate'];

const DESCRIPTIONS: Record<StressScenario, string> = {
  'rapid-spin': 'Spins back to back and waits for every spin to complete.',
  'force-stop': 'Force-stops (slams) each spin at a random moment.',
  'reset-mid-spin': 'Resets the engine at a random moment while reels are moving.',
  'destroy-recreate': 'Destroys and rebuilds every reel unit in the middle of a spin.',
};

export function StressPanel({ engine, update, config }: PanelProps) {
  const [scenario, setScenario] = useState<StressScenario>('force-stop');
  const [iterations, setIterations] = useState(20);
  const [maxInterrupt, setMaxInterrupt] = useState(600);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [report, setReport] = useState<StressReport | null>(null);
  const runnerRef = useRef<StressRunner | null>(null);

  useEffect(() => () => runnerRef.current?.cancel(), []);

  const run = async () => {
    if (!engine || runnerRef.current) return;
    if (config.response.manual) update({ response: { manual: false } });
    const runner = new StressRunner(engine);
    runnerRef.current = runner;
    setReport(null);
    setProgress([0, iterations]);
    try {
      const result = await runner.run({
        scenario,
        iterations,
        seed: 42,
        maxInterruptMs: maxInterrupt,
        onProgress: (done, total) => setProgress([done, total]),
      });
      setReport(result);
    } finally {
      runnerRef.current = null;
      setProgress(null);
    }
  };

  const running = progress !== null;

  return (
    <>
      <Section title="Scenario" note="Interruption delays come from a seeded RNG, so a run is reproducible. Manual response is switched off for the run.">
        <Select label="Scenario" value={scenario} options={SCENARIOS} onChange={setScenario} />
        <p className="note">{DESCRIPTIONS[scenario]}</p>
        <Slider label="Iterations" value={iterations} min={5} max={200} step={5} onChange={setIterations} />
        <Slider label="Max interrupt delay" value={maxInterrupt} min={50} max={2000} step={50} unit=" ms" onChange={setMaxInterrupt} />
        <div className="button-row">
          <button type="button" className="primary" disabled={!engine || running} onClick={() => void run()}>
            Run
          </button>
          <button type="button" disabled={!running} onClick={() => runnerRef.current?.cancel()}>
            Cancel
          </button>
        </div>
        {progress && (
          <div className="progress" aria-label="Stress progress">
            <div style={{ width: `${(progress[0] / progress[1]) * 100}%` }} />
            <span>
              {progress[0]} / {progress[1]}
            </span>
          </div>
        )}
      </Section>

      {report && (
        <Section title="Report">
          <p className={`verdict ${report.leaks.length === 0 && report.errors.length === 0 ? 'ok' : 'bad'}`}>
            {report.leaks.length === 0 && report.errors.length === 0 ? 'No resource growth detected' : 'Resource growth detected'}
            {report.cancelled ? ' (cancelled)' : ''}
          </p>
          <table className="report">
            <tbody>
              <tr><td>Scenario</td><td>{report.scenario}</td></tr>
              <tr><td>Completed spins</td><td>{report.completedSpins}</td></tr>
              <tr><td>Interruptions</td><td>{report.interruptions}</td></tr>
              <tr><td>Rejected spins</td><td>{report.rejectedSpins}</td></tr>
              <tr><td>Duration</td><td>{(report.durationMs / 1000).toFixed(1)} s</td></tr>
            </tbody>
          </table>
          <table className="report">
            <thead>
              <tr><th>Metric</th><th>Before</th><th>After</th></tr>
            </thead>
            <tbody>
              {report.deltas.map((d) => (
                <tr key={d.metric} className={d.after > d.before ? 'leak' : ''}>
                  <td>{d.metric}</td>
                  <td>{d.before}</td>
                  <td>{d.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.errors.map((error) => (
            <p key={error} className="verdict bad">{error}</p>
          ))}
        </Section>
      )}
    </>
  );
}

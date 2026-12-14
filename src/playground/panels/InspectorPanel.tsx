import { useEffect, useRef, useState } from 'react';
import { REEL_FLAGS, type MvcLayer, type TraceMessage, type UnitSnapshot } from '@engine/index';
import { Section } from '../ui/controls';
import type { PanelProps } from './types';

const NODES: Readonly<Record<MvcLayer, { x: number; y: number; caption: string }>> = {
  Engine: { x: 180, y: 22, caption: 'ReelEngine' },
  ActiveReelsStore: { x: 180, y: 76, caption: 'ActiveReelsStore' },
  ReelsController: { x: 90, y: 132, caption: 'ReelsController' },
  SmallReelsController: { x: 270, y: 132, caption: 'SmallReelsController' },
  ReelController: { x: 180, y: 190, caption: 'ReelController ×N' },
  ReelStore: { x: 62, y: 250, caption: 'ReelStore (flags)' },
  ReelView: { x: 298, y: 250, caption: 'ReelView' },
  UpperLayer: { x: 180, y: 300, caption: 'UpperLayer twin' },
};

const EDGES: readonly [MvcLayer, MvcLayer][] = [
  ['Engine', 'ActiveReelsStore'],
  ['ActiveReelsStore', 'ReelsController'],
  ['ActiveReelsStore', 'SmallReelsController'],
  ['ReelsController', 'ActiveReelsStore'],
  ['SmallReelsController', 'ActiveReelsStore'],
  ['ReelsController', 'ReelStore'],
  ['SmallReelsController', 'ReelStore'],
  ['ReelsController', 'ReelController'],
  ['SmallReelsController', 'ReelController'],
  ['ReelStore', 'ReelController'],
  ['ReelController', 'ReelView'],
  ['ReelController', 'UpperLayer'],
];

const SHORT: Record<(typeof REEL_FLAGS)[number], string> = {
  rotating: 'rot',
  introComplete: 'intro✓',
  inLoopAnimation: 'loop',
  firstLoop: '1st',
  responseReady: 'resp',
  canStop: 'canStop',
  stopCalled: 'stopCall',
  inStopAnimation: 'inStop',
  stopComplete: 'stop✓',
  isForceStop: 'force',
  canRotate: 'canRot',
  isFixed: 'fixed',
};

const key = (from: MvcLayer, to: MvcLayer) => `${from}>${to}`;

function edgePath(from: MvcLayer, to: MvcLayer): string {
  const a = NODES[from];
  const b = NODES[to];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ox = (-dy / len) * 6;
  const oy = (dx / len) * 6;
  const sa = 18 / len;
  const sb = 22 / len;
  return `M${a.x + dx * sa + ox},${a.y + dy * sa + oy} L${b.x - dx * sb + ox},${b.y - dy * sb + oy}`;
}

export function InspectorPanel({ engine, config, part }: PanelProps & { part: 'flags' | 'flow' }) {
  const [units, setUnits] = useState<UnitSnapshot[]>([]);
  const stats = useRef(new Map<string, { count: number; last: number }>());
  const [recent, setRecent] = useState<(TraceMessage & { id: number })[]>([]);

  useEffect(() => {
    if (!engine) return;
    stats.current.clear();
    let buffer: (TraceMessage & { id: number })[] = [];
    let id = 0;
    const off = engine.events.on('trace', (m) => {
      const k = key(m.from, m.to);
      const e = stats.current.get(k) ?? { count: 0, last: 0 };
      e.count++;
      e.last = performance.now();
      stats.current.set(k, e);
      buffer.push({ ...m, id: ++id });
    });
    const timer = window.setInterval(() => {
      setUnits(engine.inspect());
      if (buffer.length) {
        const chunk = buffer;
        buffer = [];
        setRecent((prev) => [...chunk.reverse(), ...prev].slice(0, 40));
      }
    }, 100);
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, [engine]);

  const now = performance.now();
  const shown = units.filter((u) => (config.activeSet === 'main' ? u.set === 'main' : u.set !== 'main'));

  return (
    <>
      {part === 'flags' && (
      <Section title="ReelStore flags (live)" note="The store is a set of flags; reactions on them drive everything. phase is only derived from the flags for readability.">
        <div className="flags-wrap">
          <table className="flags">
            <thead>
              <tr>
                <th>reel</th>
                <th>phase</th>
                {REEL_FLAGS.map((f) => (
                  <th key={f} title={f}>
                    {SHORT[f]}
                  </th>
                ))}
                <th title="stretch loops left">str</th>
                <th title="loop repeats">rep</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.label}>
                  <td>{u.label}</td>
                  <td className={`phase-cell p-${u.phase}`}>{u.phase}</td>
                  {REEL_FLAGS.map((f) => (
                    <td key={f} className={u.flags[f] ? 'on' : ''} />
                  ))}
                  <td>{u.stretchLoopsLeft || ''}</td>
                  <td>{u.loopRepeats}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      )}

      {part === 'flow' && (
      <>
      <Section title="Message flow">
        <svg className="mvc" viewBox="0 0 360 325" role="img" aria-label="Message flow between layers">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" />
            </marker>
          </defs>
          {EDGES.map(([from, to]) => {
            const s = stats.current.get(key(from, to));
            const active = s ? now - s.last < 450 : false;
            return (
              <g key={key(from, to)} className={`edge${active ? ' active' : ''}`}>
                <path d={edgePath(from, to)} markerEnd="url(#arrow)" />
              </g>
            );
          })}
          {(Object.keys(NODES) as MvcLayer[]).map((layer) => {
            const n = NODES[layer];
            const out = EDGES.filter(([f]) => f === layer).reduce((sum, [f, t]) => sum + (stats.current.get(key(f, t))?.count ?? 0), 0);
            return (
              <g key={layer} className={`node node-${layer}`} transform={`translate(${n.x - 66},${n.y - 15})`}>
                <rect width="132" height="30" rx="7" />
                <text x="66" y="13">{n.caption}</text>
                <text x="66" y="24" className="node-count">out: {out}</text>
              </g>
            );
          })}
        </svg>
      </Section>

      <Section title="Message trace">
        <ol className="event-log">
          {recent.map((m) => (
            <li key={m.id}>
              <span className="event-type">
                {m.from} → {m.to}
              </span>
              <span className="event-body">
                {m.action}
                {m.reel ? ` (${m.reel})` : ''}
              </span>
            </li>
          ))}
        </ol>
      </Section>
      </>
      )}
    </>
  );
}

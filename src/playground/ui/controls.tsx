import { useEffect, useId, useState, type ReactNode } from 'react';

/** How a control reaches the engine; `rebuild` controls are tagged so the user knows the board is recreated. */
export type ApplyTag = 'rebuild' | 'next stop' | 'next spin';

function Tag({ tag }: { tag?: ApplyTag }) {
  if (!tag) return null;
  const title =
    tag === 'rebuild'
      ? 'Changes the object graph: the board is destroyed and created again (a running spin is cancelled).'
      : tag === 'next stop'
        ? 'Applies from the next stop; the stop that is already running keeps its curve.'
        : 'Applies from the next spin.';
  return (
    <span className={`tag tag-${tag.replace(' ', '-')}`} title={title}>
      {tag === 'rebuild' ? '⟳ rebuild' : tag}
    </span>
  );
}

const decimalsOf = (step: number): number => (step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);

interface SliderProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit?: string;
  readonly hint?: string;
  readonly tag?: ApplyTag;
  readonly disabled?: boolean;
  readonly onChange: (value: number) => void;
}

/** Range slider with an editable numeric field; both are labelled and keyboard accessible. */
export function Slider({ label, value, min, max, step, unit = '', hint, tag, disabled, onChange }: SliderProps) {
  const id = useId();
  const decimals = decimalsOf(step);
  const [draft, setDraft] = useState(value.toFixed(decimals));
  useEffect(() => setDraft(value.toFixed(decimals)), [value, decimals]);

  const commit = (raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      setDraft(value.toFixed(decimals));
      return;
    }
    const snapped = Math.round((Math.min(max, Math.max(min, n)) - min) / step) * step + min;
    const next = Number(snapped.toFixed(decimals));
    setDraft(next.toFixed(decimals));
    if (next !== value) onChange(next);
  };

  return (
    <div className={`control${disabled ? ' disabled' : ''}`} title={hint}>
      <div className="control-row">
        <label className="control-label" htmlFor={id}>
          {label} <Tag tag={tag} />
        </label>
        <span className="num-wrap">
          <input
            className="num"
            type="number"
            inputMode="decimal"
            aria-label={`${label} value`}
            min={min}
            max={max}
            step={step}
            value={draft}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
              if (e.key === 'Escape') setDraft(value.toFixed(decimals));
            }}
          />
          {unit && <span className="unit">{unit.trim()}</span>}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={`${value.toFixed(decimals)}${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

interface ToggleProps {
  readonly label: string;
  readonly checked: boolean;
  readonly hint?: string;
  readonly tag?: ApplyTag;
  readonly onChange: (checked: boolean) => void;
}

export function Toggle({ label, checked, hint, tag, onChange }: ToggleProps) {
  return (
    <label className="toggle" title={hint}>
      <input type="checkbox" role="switch" aria-checked={checked} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden />
      <span className="control-label">
        {label} <Tag tag={tag} />
      </span>
    </label>
  );
}

interface SegmentedProps<T extends string> {
  readonly label?: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly tag?: ApplyTag;
  readonly onChange: (value: T) => void;
}

/** Radio group with roving arrow-key navigation. */
export function Segmented<T extends string>({ label, value, options, tag, onChange }: SegmentedProps<T>) {
  const move = (dir: number) => {
    const i = options.findIndex((o) => o.value === value);
    const next = options[(i + dir + options.length) % options.length];
    onChange(next.value);
  };
  return (
    <div className="control">
      {label && (
        <span className="control-label">
          {label} <Tag tag={tag} />
        </span>
      )}
      <div
        className="segmented"
        role="radiogroup"
        aria-label={label}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            move(1);
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            move(-1);
          }
        }}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              className={active ? 'active' : ''}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface SelectProps<T extends string> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly onChange: (value: T) => void;
}

export function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  const id = useId();
  return (
    <div className="control">
      <label className="control-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

interface SectionProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly note?: string;
  readonly tag?: ApplyTag;
  readonly onReset?: () => void;
  /** Advanced sections start collapsed so first-time visitors see the essentials first. */
  readonly advanced?: boolean;
}

export function Section({ title, children, note, tag, onReset, advanced }: SectionProps) {
  if (advanced) {
    return (
      <details className="section advanced">
        <summary>
          <span className="section-title">
            {title} <Tag tag={tag} />
          </span>
          <span className="advanced-label">advanced</span>
        </summary>
        {onReset && (
          <button type="button" className="link-button align-end" onClick={onReset} aria-label={`Reset ${title} to defaults`}>
            Reset
          </button>
        )}
        {note && <p className="note">{note}</p>}
        {children}
      </details>
    );
  }
  return (
    <section className="section">
      <div className="section-head">
        <h3>
          {title} <Tag tag={tag} />
        </h3>
        {onReset && (
          <button type="button" className="link-button" onClick={onReset} aria-label={`Reset ${title} to defaults`}>
            Reset
          </button>
        )}
      </div>
      {note && <p className="note">{note}</p>}
      {children}
    </section>
  );
}

export function Stat({ label, value, warn = false }: { label: string; value: ReactNode; warn?: boolean }) {
  return (
    <div className={`stat${warn ? ' warn' : ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

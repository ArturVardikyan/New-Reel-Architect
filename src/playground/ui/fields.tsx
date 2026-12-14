import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { matchesQuery, usePanel } from './panelContext';
import type { HighlightTarget } from '@engine/index';

/* ---------------------------------------------------------------- field shell */

interface FieldBase {
  readonly label: string;
  /** One plain-language line under the control. */
  readonly help?: string;
  /** Longer explanation behind the (i) button; reachable by hover and keyboard focus. */
  readonly info?: string;
  /** Extra search words (technical names, synonyms). */
  readonly keywords?: string;
  /** Changing this value recreates the board. */
  readonly rebuild?: boolean;
  /** When set, the field is disabled and this reason replaces the help line. */
  readonly disabledReason?: string | null;
  readonly target?: HighlightTarget;
}

interface ShellProps extends FieldBase {
  readonly id: string;
  readonly modified: boolean;
  readonly onReset?: () => void;
  readonly control?: ReactNode;
  readonly children?: ReactNode;
}

function Info({ text, label }: { text: string; label: string }) {
  return (
    <span className="info" tabIndex={0} role="note" aria-label={`About ${label}: ${text}`} data-tip={text}>
      i
    </span>
  );
}

function FieldShell({ id, label, help, info, rebuild, disabledReason, target, modified, onReset, control, children }: ShellProps) {
  const { highlight } = usePanel();
  const disabled = Boolean(disabledReason);
  const enter = () => target && highlight(target);
  const leave = () => target && highlight(null);
  return (
    <div
      className={`field${modified ? ' modified' : ''}${disabled ? ' disabled' : ''}`}
      onMouseEnter={enter}
      onMouseLeave={leave}
      onFocusCapture={enter}
      onBlurCapture={leave}
    >
      <div className="field-head">
        <span className="field-dot" aria-hidden title={modified ? 'Changed from default' : undefined} />
        <span className="field-name">
          <label className="field-label" htmlFor={id}>
            {label}
          </label>
          {info && <Info text={info} label={label} />}
        </span>
        <span className="field-control">{control}</span>
        <button
          type="button"
          className="field-reset"
          aria-label={`Reset ${label} to default`}
          title="Reset to default"
          tabIndex={modified ? 0 : -1}
          aria-hidden={!modified}
          onClick={onReset}
        >
          ↺
        </button>
      </div>
      {children}
      {(disabledReason || help || rebuild) && (
        <p className="field-help">
          {disabledReason ?? help}
          {rebuild && !disabledReason && <span className="rebuild-note"> ⟳ rebuilds the board when you let go</span>}
        </p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- number */

const decimalsOf = (step: number): number => (step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);

interface NumberFieldProps extends FieldBase {
  readonly value: number;
  readonly defaultValue: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit?: string;
  readonly onChange: (value: number) => void;
}

/**
 * Slider + editable number. The number can be typed (Enter commits, Esc reverts), stepped with
 * arrows (Shift = ×10) or scrubbed by dragging horizontally, like in design tools.
 */
export function NumberField(props: NumberFieldProps) {
  const { label, help, info, keywords, value, defaultValue, min, max, step, unit = '', onChange, disabledReason } = props;
  const { query } = usePanel();
  const id = useId();
  const decimals = decimalsOf(step);
  // Fields that rebuild the board preview the value while dragging and apply it on release:
  // one rebuild per gesture instead of the board flickering through every step.
  const [live, setLive] = useState<number | null>(null);
  const shown = live ?? value;
  const [draft, setDraft] = useState(shown.toFixed(decimals));
  const scrub = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  useEffect(() => setDraft(shown.toFixed(decimals)), [shown, decimals]);

  if (!matchesQuery(query, label, help, info, keywords)) return null;

  const preview = (n: number) => {
    if (props.rebuild) setLive(n === value ? null : n);
    else if (n !== value) onChange(n);
  };
  const release = () => {
    if (live === null) return;
    setLive(null);
    if (live !== value) onChange(live);
  };

  const clamp = (n: number) => {
    const snapped = Math.round((Math.min(max, Math.max(min, n)) - min) / step) * step + min;
    return Number(snapped.toFixed(decimals));
  };
  const commit = (raw: string) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return setDraft(value.toFixed(decimals));
    const next = clamp(n);
    setDraft(next.toFixed(decimals));
    if (next !== value) onChange(next);
  };
  const disabled = Boolean(disabledReason);

  const numberControl = (
    <span
      className="num-field"
      onPointerDown={(e) => {
        if (disabled || (e.target as HTMLElement).tagName === 'INPUT') return;
        scrub.current = { x: e.clientX, start: value, moved: false };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const s = scrub.current;
        if (!s) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 2) s.moved = true;
        const range = max - min;
        preview(clamp(s.start + (dx / 240) * range));
      }}
      onPointerUp={() => {
        scrub.current = null;
        release();
      }}
      title="Drag sideways to scrub, or type a value"
    >
      <input
        id={`${id}-num`}
        className="num"
        type="text"
        inputMode="decimal"
        aria-label={`${label} value`}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
          else if (e.key === 'Escape') setDraft(value.toFixed(decimals));
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            const next = clamp(value + delta);
            if (next !== value) onChange(next);
          }
        }}
      />
      {unit && <span className="unit">{unit.trim()}</span>}
    </span>
  );

  return (
    <FieldShell
      {...props}
      id={id}
      modified={Math.abs(value - defaultValue) > step / 2}
      onReset={() => onChange(defaultValue)}
      control={numberControl}
    >
      <input
        id={id}
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        disabled={disabled}
        aria-valuetext={`${shown.toFixed(decimals)}${unit}`}
        onChange={(e) => preview(Number(e.target.value))}
        onPointerUp={release}
        onKeyUp={release}
        onBlur={release}
      />
    </FieldShell>
  );
}

/* ---------------------------------------------------------------- switch */

interface SwitchFieldProps extends FieldBase {
  readonly value: boolean;
  readonly defaultValue: boolean;
  readonly onChange: (value: boolean) => void;
}

export function SwitchField(props: SwitchFieldProps) {
  const { label, help, info, keywords, value, defaultValue, onChange, disabledReason } = props;
  const { query } = usePanel();
  const id = useId();
  if (!matchesQuery(query, label, help, info, keywords)) return null;
  return (
    <FieldShell
      {...props}
      id={id}
      modified={value !== defaultValue}
      onReset={() => onChange(defaultValue)}
      control={
        <span className="switch">
          <input id={id} type="checkbox" role="switch" checked={value} disabled={Boolean(disabledReason)} onChange={(e) => onChange(e.target.checked)} />
          <span className="switch-track" aria-hidden />
        </span>
      }
    />
  );
}

/* ---------------------------------------------------------------- choice (segmented) */

interface ChoiceFieldProps<T extends string> extends FieldBase {
  readonly value: T;
  readonly defaultValue: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (value: T) => void;
}

export function ChoiceField<T extends string>(props: ChoiceFieldProps<T>) {
  const { label, help, info, keywords, value, defaultValue, options, onChange, disabledReason } = props;
  const { query } = usePanel();
  const id = useId();
  if (!matchesQuery(query, label, help, info, keywords, options.map((o) => o.label).join(' '))) return null;
  const move = (dir: number) => {
    const i = options.findIndex((o) => o.value === value);
    onChange(options[(i + dir + options.length) % options.length].value);
  };
  return (
    <FieldShell {...props} id={id} modified={value !== defaultValue} onReset={() => onChange(defaultValue)}>
      <div
        id={id}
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
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            tabIndex={o.value === value ? 0 : -1}
            className={o.value === value ? 'active' : ''}
            disabled={Boolean(disabledReason)}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </FieldShell>
  );
}

/* ---------------------------------------------------------------- free-form block that also respects search */

export function Block({ keywords, children, className }: { keywords: string; children: ReactNode; className?: string }) {
  const { query } = usePanel();
  if (!matchesQuery(query, keywords)) return null;
  return <div className={`field block ${className ?? ''}`}>{children}</div>;
}

/* ---------------------------------------------------------------- group inside a section */

/**
 * A small titled group of related fields. When search hides every field in it, the CSS hides the
 * whole group (`:has`), so no empty headings remain.
 */
export function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="field-group" role="group" aria-labelledby={id}>
      <div className="field-group-title" id={id}>
        {title}
      </div>
      <div className="field-list">{children}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- section */

interface SettingsSectionProps {
  readonly id: string;
  readonly title: string;
  /** One line: what this part of the engine does. */
  readonly summary: string;
  readonly modified: boolean;
  readonly onReset: () => void;
  readonly children: ReactNode;
  readonly advanced?: ReactNode;
  readonly advancedCount?: number;
  /** Forces the Advanced part open (e.g. a reel was picked on the stage). */
  readonly advancedOpen?: boolean;
  readonly target?: HighlightTarget;
}

/** One pipeline stage: core controls first, the rest behind a labelled "Advanced (n)" disclosure. */
export function SettingsSection({ id, title, summary, modified, onReset, children, advanced, advancedCount, advancedOpen, target }: SettingsSectionProps) {
  const { query, highlight } = usePanel();
  const searching = query.length > 0;
  return (
    <section className={`settings-section${modified ? ' modified' : ''}`} id={`section-${id}`} aria-labelledby={`section-${id}-title`}>
      <header
        className="settings-section-head"
        onMouseEnter={() => target && highlight(target)}
        onMouseLeave={() => target && highlight(null)}
      >
        <h3 id={`section-${id}-title`}>
          {title}
          {modified && <span className="section-dot" title="Some values differ from the defaults" />}
        </h3>
        {modified && (
          <button type="button" className="link-button" onClick={onReset} aria-label={`Reset ${title} to defaults`}>
            Reset section
          </button>
        )}
      </header>
      {!searching && <p className="section-summary">{summary}</p>}
      <div className="field-list">{children}</div>
      {advanced &&
        (searching ? (
          <div className="field-list">{advanced}</div>
        ) : (
          <details className="advanced" open={advancedOpen ? true : undefined}>
            <summary>
              Advanced{advancedCount ? ` (${advancedCount})` : ''}
            </summary>
            <div className="field-list">{advanced}</div>
          </details>
        ))}
    </section>
  );
}

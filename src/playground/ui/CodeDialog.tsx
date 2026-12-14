import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReelEngineConfig } from '@engine/index';
import { changedSettings, setupCode } from '../configShare';

type View = 'code' | 'changes' | 'full';

const VIEWS: readonly { id: View; label: string }[] = [
  { id: 'code', label: 'Setup code' },
  { id: 'changes', label: 'Changed settings' },
  { id: 'full', label: 'Full config' },
];

interface CodeDialogProps {
  readonly open: boolean;
  readonly config: ReelEngineConfig;
  readonly onClose: () => void;
  readonly onCopyLink: () => void;
}

/** The current setup as engine code and JSON, ready to copy. Native <dialog>: focus trap and Esc for free. */
export function CodeDialog({ open, config, onClose, onCopyLink }: CodeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>('code');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(id);
  }, [copied]);

  const text = useMemo(() => {
    if (!open) return '';
    if (view === 'code') return setupCode(config);
    if (view === 'changes') return JSON.stringify(changedSettings(config), null, 2);
    return JSON.stringify(config, null, 2);
  }, [open, view, config]);

  const changedCount = useMemo(() => (open ? countLeaves(changedSettings(config)) : 0), [open, config]);

  const copy = () => {
    navigator.clipboard?.writeText(text).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };

  return (
    <dialog
      ref={ref}
      className="code-dialog"
      aria-labelledby="code-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="code-head">
        <h2 id="code-title">Your setup as code</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="field-help">
        {changedCount === 0
          ? 'Everything is at its default, so the engine needs no config at all.'
          : changedCount === 1
            ? '1 setting differs from the defaults. The code passes only that one.'
            : `${changedCount} settings differ from the defaults. The code passes only those.`}
      </p>
      <div className="segmented code-views" role="radiogroup" aria-label="What to show">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="radio" aria-checked={view === v.id} className={view === v.id ? 'active' : ''} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      <pre className="code-out" tabIndex={0} aria-label={VIEWS.find((v) => v.id === view)?.label}>
        <code>{text}</code>
      </pre>
      <div className="code-actions">
        <button type="button" onClick={onCopyLink}>
          Copy link to this setup
        </button>
        <button type="button" className="primary" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </dialog>
  );
}

function countLeaves(value: unknown): number {
  if (value && typeof value === 'object' && !Array.isArray(value)) return Object.values(value).reduce<number>((n, v) => n + countLeaves(v), 0);
  return 1;
}

import { useEffect } from 'react';
import { usePanel } from '../ui/panelContext';
import { BoardsSection } from './BoardsSection';
import type { SettingsProps } from './common';
import { MotionSection } from './MotionSection';
import { ReelsSection } from './ReelsSection';
import { ResponseSection } from './ResponseSection';
import { UpperSection } from './UpperSection';

const SECTIONS = [
  { id: 'reels', label: 'Reels' },
  { id: 'motion', label: 'Motion' },
  { id: 'response', label: 'Result' },
  { id: 'upper', label: 'Upper layer' },
  { id: 'boards', label: 'Hold boards' },
] as const;

/**
 * All settings in one scroll, ordered like the pipeline. A sticky bar jumps between sections;
 * each section shows its core controls and keeps the rest behind "Advanced (n)".
 */
export function SettingsPanel(props: SettingsProps) {
  const { query } = usePanel();

  // A reel picked on the stage opens the Reels section.
  useEffect(() => {
    if (props.selectedReel === null) return;
    document.getElementById('section-reels')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [props.selectedReel]);

  return (
    <div className="settings">
      {!query && (
        <nav className="section-nav" aria-label="Jump to section">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#section-${s.id}`} onClick={(e) => {
              e.preventDefault();
              document.getElementById(`section-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}>
              {s.label}
            </a>
          ))}
        </nav>
      )}
      <ReelsSection {...props} />
      <MotionSection {...props} />
      <ResponseSection {...props} />
      <UpperSection {...props} />
      <BoardsSection {...props} />
      {query && <p className="no-results">Only settings matching “{query}” are shown.</p>}
    </div>
  );
}

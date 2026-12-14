import { useEffect, useRef } from 'react';

interface WelcomeDialogProps {
  readonly open: boolean;
  readonly onTour: () => void;
  readonly onClose: () => void;
}

/** First-visit introduction. Uses the native <dialog>: focus trap, Esc and backdrop for free. */
export function WelcomeDialog({ open, onTour, onClose }: WelcomeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="welcome"
      aria-labelledby="welcome-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <h2 id="welcome-title">Welcome to the Reel Architecture playground</h2>
      <p>
        This page takes a slot machine's reels apart so you can see how they work inside. Nothing here is a game: there
        are no bets, no wins and no server. Results come from a local random generator.
      </p>
      <ul className="welcome-points">
        <li>
          <b>Spin</b> with the button or <kbd>Space</kbd>.
        </li>
        <li>
          <b>Demo</b> on the right has short guided demos: one click sets everything up for you.
        </li>
        <li>
          <b>Settings</b> has every parameter, grouped like the pipeline. Changes apply <b>instantly</b>, even during a spin. Hover a setting to see on the stage what it affects.
        </li>
      </ul>
      <div className="welcome-actions">
        <button type="button" className="primary" onClick={onTour} autoFocus>
          Show me a demo
        </button>
        <button type="button" onClick={onClose}>
          Explore on my own
        </button>
      </div>
    </dialog>
  );
}

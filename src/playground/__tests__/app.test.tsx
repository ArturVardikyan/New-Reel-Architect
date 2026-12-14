import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { DEFAULT_CONFIG, EventBus, mergeConfig, type EngineEvents, type ReelEngineConfig } from '@engine/index';
import { configLink } from '../configShare';

/* ------------------------------------------------------------------ fake engine
   The interface only talks to the engine API, so a fake with the same surface stands in for
   Pixi + GSAP. Its state is plain fields the tests flip, and events go through the real bus. */

class FakeEngine {
  readonly events = new EventBus<EngineEvents>();
  readonly active = { isRotating: false };
  awaitingResponse = false;
  currentConfig: ReelEngineConfig;
  readonly spin = vi.fn(() => {
    this.active.isRotating = true;
    this.awaitingResponse = true;
    this.events.emit('spin:start', {} as EngineEvents['spin:start']);
    return true;
  });
  readonly forceStop = vi.fn();
  readonly reset = vi.fn();
  readonly rebuild = vi.fn();
  readonly releaseFixed = vi.fn();
  readonly deliverResponse = vi.fn(() => {
    this.awaitingResponse = false;
    this.events.emit('spin:response', {} as EngineEvents['spin:response']);
  });
  readonly highlight = vi.fn();
  readonly configure = vi.fn((patch: Partial<ReelEngineConfig>) => {
    this.currentConfig = mergeConfig(this.currentConfig, patch);
  });
  inspect = () => [] as { label: string; phase: string }[];
  animationCache = () => undefined;

  constructor(config: ReelEngineConfig) {
    this.currentConfig = config;
  }
}

const stage = vi.hoisted(() => ({ engine: null as unknown, initialConfig: null as unknown }));

vi.mock('../PixiStage', () => ({
  PixiStage: ({ initialConfig, onReady }: { initialConfig: ReelEngineConfig; onReady: (e: unknown, a: unknown) => void }) => {
    useEffect(() => {
      stage.initialConfig = initialConfig;
      stage.engine = new FakeEngine(initialConfig);
      onReady(stage.engine, { renderer: { name: 'webgl' } });
      // eslint-disable-next-line react-hooks/exhaustive-deps -- mounts once, like the real stage
    }, []);
    return <div data-testid="stage" />;
  },
}));

// The drawer's tools read live engine internals; here only the drawer itself is under test.
vi.mock('../panels/InspectorPanel', () => ({ InspectorPanel: ({ part }: { part: string }) => <p>inspector {part}</p> }));
vi.mock('../panels/DiagnosticsPanel', () => ({ DiagnosticsPanel: () => <p>diagnostics</p> }));
vi.mock('../panels/StressPanel', () => ({ StressPanel: () => <p>stress</p> }));

const { App } = await import('../App');

const engine = () => stage.engine as FakeEngine;

async function renderApp({ welcomeSeen = true } = {}) {
  if (welcomeSeen) window.localStorage.setItem('reel-architecture-playground.welcome-seen', '1');
  render(<App />);
  await waitFor(() => expect(stage.engine).not.toBeNull());
  return engine();
}

const header = () => screen.getByRole('banner');
const panel = () => screen.getByRole('complementary', { name: 'Controls' });
const modeButton = (name: 'Demo' | 'Settings') => within(screen.getByRole('group', { name: 'Panel mode' })).getByRole('button', { name });

beforeEach(() => {
  stage.engine = null;
  stage.initialConfig = null;
});

describe('first visit', () => {
  it('opens the introduction once and remembers it was closed', async () => {
    await renderApp({ welcomeSeen: false });
    const dialog = screen.getByRole('dialog', { name: /Welcome/ });
    expect((dialog as HTMLDialogElement).open).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Explore on my own' }));
    expect((dialog as HTMLDialogElement).open).toBe(false);
    expect(window.localStorage.getItem('reel-architecture-playground.welcome-seen')).toBe('1');
  });

  it('"Show me a demo" runs the first guided demo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const e = await renderApp({ welcomeSeen: false });
    fireEvent.click(screen.getByRole('button', { name: 'Show me a demo' }));
    expect(e.reset).toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(e.spin).toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('spin controls', () => {
  it('a key event from the window itself does not break the shortcuts', async () => {
    const e = await renderApp();
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(e.spin).toHaveBeenCalledTimes(1);
  });

  it('Space spins, and force-stops while the reels turn', async () => {
    const e = await renderApp();
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    expect(e.spin).toHaveBeenCalledTimes(1);
    expect(within(header()).getByRole('button', { name: 'Force stop' })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    expect(e.forceStop).toHaveBeenCalledTimes(1);
  });

  it('Space inside a text field types instead of spinning', async () => {
    const e = await renderApp();
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search settings' }), { key: ' ', code: 'Space' });
    expect(e.spin).not.toHaveBeenCalled();
  });

  it('the status line follows the spin phases', async () => {
    const e = await renderApp();
    expect(screen.getByText('Idle')).toBeTruthy();
    fireEvent.click(within(header()).getByRole('button', { name: 'Spin' }));
    expect(screen.getByText('Waiting for the result')).toBeTruthy();
    act(() => e.deliverResponse());
    expect(screen.getByText('Spinning')).toBeTruthy();
    act(() => {
      e.active.isRotating = false;
      e.events.emit('spin:complete', {} as EngineEvents['spin:complete']);
    });
    expect(screen.getByText('Idle')).toBeTruthy();
  });

  it('"Send result" sits in the header in manual mode and works only while the reels wait', async () => {
    window.location.hash = new URL(configLink(mergeConfig(DEFAULT_CONFIG, { response: { manual: true } }))).hash;
    const e = await renderApp();
    const send = within(header()).getByRole('button', { name: 'Send result' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(within(header()).getByRole('button', { name: 'Spin' }));
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    expect(e.deliverResponse).toHaveBeenCalledTimes(1);
    expect(send.disabled).toBe(true);
  });
});

describe('panel', () => {
  it('starts in Demo and switches to Settings', async () => {
    await renderApp();
    expect(modeButton('Demo').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Guided demos')).toBeTruthy();
    fireEvent.click(modeButton('Settings'));
    expect(modeButton('Settings').getAttribute('aria-pressed')).toBe('true');
    for (const section of ['Reels', 'Motion', 'Result & anticipation', 'Upper layer', 'Hold boards']) {
      expect(screen.getByRole('region', { name: section })).toBeTruthy();
    }
  });

  it('typing a search opens Settings with only the matching fields', async () => {
    await renderApp();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings' }), { target: { value: 'slow motion' } });
    expect(modeButton('Settings').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Slow motion value')).toBeTruthy();
    expect(screen.queryByLabelText('Loop time value')).toBeNull();
    expect(screen.getByText(/Only settings matching/)).toBeTruthy();
  });

  it('a live setting reaches the engine at once, as a patch', async () => {
    const e = await renderApp();
    fireEvent.click(modeButton('Settings'));
    const input = screen.getByLabelText('Slow motion value');
    fireEvent.change(input, { target: { value: '0.5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(e.configure).toHaveBeenLastCalledWith({ timing: { timeScale: 0.5 } });
  });

  it('a geometry setting rebuilds the board once, after the gesture', async () => {
    const e = await renderApp();
    fireEvent.click(modeButton('Settings'));
    const reels = screen.getByLabelText('Reels value');
    fireEvent.change(reels, { target: { value: '4' } });
    fireEvent.keyDown(reels, { key: 'Enter' });
    await waitFor(() => expect(e.configure).toHaveBeenCalled());
    expect(e.configure).toHaveBeenCalledTimes(1);
    expect((e.configure.mock.calls[0][0] as ReelEngineConfig).structure.main.reelCount).toBe(4);
  });

  it('a reel clicked on the stage opens its settings', async () => {
    const e = await renderApp();
    act(() => e.events.emit('reel:selected', { index: 2 }));
    expect(modeButton('Settings').getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(e.highlight).toHaveBeenLastCalledWith({ kind: 'reel', index: 2 }));
  });

  it('hovering a field outlines what it affects, after a short pause', async () => {
    const e = await renderApp();
    fireEvent.click(modeButton('Settings'));
    e.highlight.mockClear();
    const field = screen.getByLabelText('Loop time value').closest('.field') as HTMLElement;
    fireEvent.mouseEnter(field);
    expect(e.highlight).not.toHaveBeenCalled();
    await waitFor(() => expect(e.highlight).toHaveBeenLastCalledWith({ kind: 'reels' }));
  });

  it('Reset all brings every setting back to its default', async () => {
    const e = await renderApp();
    fireEvent.click(modeButton('Settings'));
    const input = screen.getByLabelText('Slow motion value') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '0.5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));
    expect(e.configure).toHaveBeenLastCalledWith(DEFAULT_CONFIG);
    expect((screen.getByLabelText('Slow motion value') as HTMLInputElement).value).toBe('1.00');
  });
});

describe('sharing', () => {
  it('Show code lists only what changed, in three views', async () => {
    await renderApp();
    fireEvent.click(modeButton('Settings'));
    const input = screen.getByLabelText('Slow motion value');
    fireEvent.change(input, { target: { value: '0.5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(within(panel()).getByRole('button', { name: 'Show code' }));
    const dialog = screen.getByRole('dialog', { name: 'Your setup as code' });
    expect(within(dialog).getByText('1 setting differs from the defaults. The code passes only that one.')).toBeTruthy();
    expect(dialog.querySelector('code')?.textContent).toContain('timeScale: 0.5');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Full config' }));
    expect(dialog.querySelector('code')?.textContent).toContain('"speedDuration"');
  });

  it('Copy link puts a link with the changes on the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await renderApp();
    fireEvent.click(modeButton('Settings'));
    const input = screen.getByLabelText('Slow motion value');
    fireEvent.change(input, { target: { value: '0.5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(within(panel()).getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toMatch(/#config=/);
    expect(await screen.findByText(/Link copied/)).toBeTruthy();
  });

  it('a shared link wins over remembered settings and then leaves the address bar', async () => {
    window.localStorage.setItem(
      'reel-architecture-playground.config',
      JSON.stringify({ version: 3, config: mergeConfig(DEFAULT_CONFIG, { timing: { timeScale: 2 } }) }),
    );
    window.location.hash = new URL(configLink(mergeConfig(DEFAULT_CONFIG, { timing: { timeScale: 0.25 } }))).hash;
    await renderApp();
    expect((stage.initialConfig as ReelEngineConfig).timing.timeScale).toBe(0.25);
    expect(window.location.hash).toBe('');
    expect(await screen.findByText('Settings loaded from the link')).toBeTruthy();
  });
});

describe('debug drawer', () => {
  it('the backtick key and the footer button open and close it', async () => {
    await renderApp();
    expect(screen.queryByRole('region', { name: 'Debug tools' })).toBeNull();
    fireEvent.keyDown(document.body, { key: '`' });
    expect(screen.getByRole('region', { name: 'Debug tools' })).toBeTruthy();
    expect(screen.getByText('inspector flags')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Debug tools/ }));
    expect(screen.queryByRole('region', { name: 'Debug tools' })).toBeNull();
  });

  it('its tabs follow the arrow keys', async () => {
    await renderApp();
    fireEvent.keyDown(document.body, { key: '`' });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Store flags' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Message flow' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('inspector flow')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Message flow' }), { key: 'ArrowLeft' });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Store flags' }), { key: 'ArrowLeft' });
    expect(screen.getByText('stress')).toBeTruthy();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_CONFIG, buildStopCurvePath } from '@engine/index';
import { CurveEditor } from '../settings/CurveEditor';
import { PanelContext } from '../ui/panelContext';

const curves = DEFAULT_CONFIG.timing.curves.byKey;

function setup(query = '') {
  const onChange = vi.fn();
  const highlight = vi.fn();
  render(
    <PanelContext.Provider value={{ query, highlight }}>
      <CurveEditor curveKey="standard" params={curves.standard} defaults={curves.standard} all={curves} durationSec={0.4} onChange={onChange} />
    </PanelContext.Provider>,
  );
  return { onChange, highlight };
}

const openEditor = () => fireEvent.click(screen.getByRole('button', { name: /Landing curve \(standard\)/ }));

describe('CurveEditor', () => {
  it('starts as a compact row that summarises the curve', () => {
    setup();
    const row = screen.getByRole('button', { name: /Landing curve \(standard\)/ });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(row.textContent).toContain(`bounce ${Math.round(curves.standard.overshoot * 100)}%`);
    expect(screen.queryByRole('group', { name: /Landing curve editor/ })).toBeNull();
  });

  it('opens into an editor with two keyboard-operable handles', () => {
    setup();
    openEditor();
    expect(screen.getByRole('group', { name: /Landing curve editor/ })).toBeTruthy();
    const land = screen.getByRole('slider', { name: 'Touches the row at' });
    const peak = screen.getByRole('slider', { name: 'Bounce peak' });
    expect(land.getAttribute('aria-valuenow')).toBe(String(Math.round(curves.standard.landTime * 100)));
    expect(peak.getAttribute('aria-valuetext')).toContain('bounce');
  });

  it('arrow keys move the handles; Shift takes bigger steps', () => {
    const { onChange } = setup();
    openEditor();
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Touches the row at' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith({ landTime: Math.round((curves.standard.landTime + 0.01) * 1000) / 1000 });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Touches the row at' }), { key: 'ArrowLeft', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ landTime: Math.round((curves.standard.landTime - 0.05) * 1000) / 1000 });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Bounce peak' }), { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith({ overshoot: Math.round((curves.standard.overshoot + 0.005) * 1000) / 1000 });
  });

  it('handles stay inside the allowed range', () => {
    const onChange = vi.fn();
    render(
      <CurveEditor
        curveKey="standard"
        params={{ ...curves.standard, overshoot: 0.3 }}
        defaults={curves.standard}
        all={curves}
        durationSec={0.4}
        onChange={onChange}
      />,
    );
    openEditor();
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Bounce peak' }), { key: 'ArrowUp', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith({ overshoot: 0.3 });
  });

  it('compares with the default, another speed or nothing', () => {
    setup();
    openEditor();
    const select = screen.getByRole('combobox', { name: 'Compare with' }) as HTMLSelectElement;
    expect(select.value).toBe('default');
    expect([...select.options].map((o) => o.textContent)).not.toContain('Standard');
    expect(document.querySelectorAll('.curve-lane')).toHaveLength(2);
    fireEvent.change(select, { target: { value: 'turbo' } });
    expect(screen.getByText('Turbo', { selector: '.legend-compare' })).toBeTruthy();
    fireEvent.change(select, { target: { value: 'none' } });
    expect(document.querySelectorAll('.curve-lane')).toHaveLength(1);
    expect(document.querySelector('.curve-compare')).toBeNull();
  });

  it('resets the curve and copies its CustomEase path', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const { onChange } = setup();
    openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Reset curve' }));
    expect(onChange).toHaveBeenLastCalledWith(curves.standard);
    fireEvent.click(screen.getByRole('button', { name: 'Copy CustomEase path' }));
    expect(writeText).toHaveBeenCalledWith(buildStopCurvePath(curves.standard));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
  });

  it('shows the real landing time and can pause the preview', () => {
    setup();
    openEditor();
    expect(screen.getByText(/Real landing time 0\.40 s, shown 4× slower/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Preview at ¼ speed/ }));
    expect(screen.getByText(/Real landing time 0\.40 s$/)).toBeTruthy();
    const toggle = screen.getByRole('button', { name: 'Pause' });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Play' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('is found by search words and hidden by others', () => {
    setup('bounce');
    expect(screen.getByRole('button', { name: /Landing curve/ })).toBeTruthy();
  });

  it('hides when the search does not match', () => {
    setup('symbol width');
    expect(screen.queryByRole('button', { name: /Landing curve/ })).toBeNull();
  });
});

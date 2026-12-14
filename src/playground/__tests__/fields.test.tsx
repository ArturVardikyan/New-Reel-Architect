import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChoiceField, FieldGroup, NumberField, SettingsSection, SwitchField } from '../ui/fields';
import { PanelContext, matchesQuery } from '../ui/panelContext';

/** A NumberField that owns its value, like the real panel does through the config. */
function Num(props: { initial?: number; rebuild?: boolean; disabledReason?: string | null; onChange?: (v: number) => void }) {
  const [value, setValue] = useState(props.initial ?? 0.5);
  return (
    <NumberField
      label="Loop time"
      help="One pass of the strip."
      value={value}
      defaultValue={0.5}
      min={0.1}
      max={1.5}
      step={0.05}
      unit="s"
      rebuild={props.rebuild}
      disabledReason={props.disabledReason}
      onChange={(v) => {
        props.onChange?.(v);
        setValue(v);
      }}
    />
  );
}

const numberInput = () => screen.getByLabelText('Loop time value') as HTMLInputElement;
const slider = () => screen.getByRole('slider') as HTMLInputElement;

describe('matchesQuery', () => {
  it('needs every word somewhere in the texts', () => {
    expect(matchesQuery('', 'anything')).toBe(true);
    expect(matchesQuery('loop time', 'Loop time', 'speedDuration')).toBe(true);
    expect(matchesQuery('loop bounce', 'Loop time')).toBe(false);
    expect(matchesQuery('speedduration', 'Loop time', 'speedDuration')).toBe(true);
  });
});

describe('NumberField', () => {
  it('shows the value with its unit and the help line', () => {
    render(<Num />);
    expect(numberInput().value).toBe('0.50');
    expect(screen.getByText('s')).toBeTruthy();
    expect(screen.getByText('One pass of the strip.')).toBeTruthy();
  });

  it('commits a typed value on Enter, snapped to the step and clamped to the range', () => {
    const onChange = vi.fn();
    render(<Num onChange={onChange} />);
    fireEvent.change(numberInput(), { target: { value: '0.73' } });
    fireEvent.keyDown(numberInput(), { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith(0.75);
    fireEvent.change(numberInput(), { target: { value: '99' } });
    fireEvent.keyDown(numberInput(), { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith(1.5);
  });

  it('reverts text that is not a number, and Escape drops the draft', () => {
    const onChange = vi.fn();
    render(<Num onChange={onChange} />);
    fireEvent.change(numberInput(), { target: { value: 'abc' } });
    fireEvent.blur(numberInput());
    expect(numberInput().value).toBe('0.50');
    fireEvent.change(numberInput(), { target: { value: '0.9' } });
    fireEvent.keyDown(numberInput(), { key: 'Escape' });
    expect(numberInput().value).toBe('0.50');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('steps with the arrow keys, ten steps with Shift', () => {
    const onChange = vi.fn();
    render(<Num onChange={onChange} />);
    fireEvent.keyDown(numberInput(), { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(0.55);
    fireEvent.keyDown(numberInput(), { key: 'ArrowDown', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(0.05 + 0.05);
  });

  it('marks a changed value and resets it to the default', () => {
    render(<Num initial={0.9} />);
    const reset = screen.getByRole('button', { name: 'Reset Loop time to default', hidden: true });
    expect(reset.getAttribute('aria-hidden')).toBe('false');
    expect(reset.closest('.field')?.classList.contains('modified')).toBe(true);
    fireEvent.click(reset);
    expect(numberInput().value).toBe('0.50');
    expect(reset.closest('.field')?.classList.contains('modified')).toBe(false);
  });

  it('a live field applies every slider step at once', () => {
    const onChange = vi.fn();
    render(<Num onChange={onChange} />);
    fireEvent.change(slider(), { target: { value: '0.8' } });
    expect(onChange).toHaveBeenCalledWith(0.8);
  });

  it('a field that rebuilds the board previews while dragging and applies once on release', () => {
    const onChange = vi.fn();
    render(<Num rebuild onChange={onChange} />);
    fireEvent.change(slider(), { target: { value: '0.8' } });
    fireEvent.change(slider(), { target: { value: '1' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(numberInput().value).toBe('1.00');
    fireEvent.pointerUp(slider());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(1);
    expect(screen.getByText(/rebuilds the board when you let go/)).toBeTruthy();
  });

  it('a disabled field says why, instead of its help', () => {
    render(<Num disabledReason="Turn on Wind-up to use this." />);
    expect(screen.getByText('Turn on Wind-up to use this.')).toBeTruthy();
    expect(screen.queryByText('One pass of the strip.')).toBeNull();
    expect(slider().disabled).toBe(true);
    expect(numberInput().disabled).toBe(true);
  });

  it('hides itself when the search does not match', () => {
    render(
      <PanelContext.Provider value={{ query: 'bounce', highlight: () => undefined }}>
        <Num />
      </PanelContext.Provider>,
    );
    expect(screen.queryByLabelText('Loop time value')).toBeNull();
  });

  it('outlines its target on the stage while hovered', () => {
    const highlight = vi.fn();
    render(
      <PanelContext.Provider value={{ query: '', highlight }}>
        <NumberField label="Gap" value={1} defaultValue={1} min={0} max={4} step={1} onChange={() => undefined} target={{ kind: 'reels' }} />
      </PanelContext.Provider>,
    );
    const field = screen.getByText('Gap').closest('.field') as HTMLElement;
    fireEvent.mouseEnter(field);
    expect(highlight).toHaveBeenLastCalledWith({ kind: 'reels' });
    fireEvent.mouseLeave(field);
    expect(highlight).toHaveBeenLastCalledWith(null);
  });
});

describe('SwitchField and ChoiceField', () => {
  it('a switch toggles and resets', () => {
    const onChange = vi.fn();
    render(<SwitchField label="Anticipation" value={false} defaultValue={true} onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Anticipation' }));
    expect(onChange).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Reset Anticipation to default' }));
    expect(onChange).toHaveBeenLastCalledWith(true);
  });

  it('a choice is a radio group: click picks, arrows move and wrap', () => {
    const onChange = vi.fn();
    const options = [
      { value: 'standard', label: 'Standard' },
      { value: 'fast', label: 'Fast' },
      { value: 'turbo', label: 'Turbo' },
    ] as const;
    render(<ChoiceField label="Speed" value="standard" defaultValue="standard" options={options} onChange={onChange} />);
    const group = screen.getByRole('radiogroup', { name: 'Speed' });
    expect(screen.getByRole('radio', { name: 'Standard' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Fast' }).tabIndex).toBe(-1);
    fireEvent.click(screen.getByRole('radio', { name: 'Turbo' }));
    expect(onChange).toHaveBeenLastCalledWith('turbo');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('fast');
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('turbo');
  });
});

describe('SettingsSection', () => {
  const section = (query = '', modified = false, onReset = vi.fn()) => (
    <PanelContext.Provider value={{ query, highlight: () => undefined }}>
      <SettingsSection
        id="motion"
        title="Motion"
        summary="How fast the reels spin."
        modified={modified}
        onReset={onReset}
        advancedCount={1}
        advanced={<SwitchField label="Squash symbols on landing" value={false} defaultValue={false} onChange={() => undefined} />}
      >
        <FieldGroup title="Speed">
          <SwitchField label="Wind-up before spinning" value={true} defaultValue={true} onChange={() => undefined} />
        </FieldGroup>
      </SettingsSection>
    </PanelContext.Provider>
  );

  it('keeps rare options behind a labelled Advanced disclosure', () => {
    render(section());
    expect(screen.getByRole('region', { name: 'Motion' })).toBeTruthy();
    expect(screen.getByText('Advanced (1)')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Speed' })).toBeTruthy();
    const details = screen.getByText('Advanced (1)').closest('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
  });

  it('while searching, shows matching advanced fields directly and hides the summary', () => {
    render(section('squash'));
    expect(screen.queryByText('Advanced (1)')).toBeNull();
    expect(screen.queryByText('How fast the reels spin.')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Squash symbols on landing' })).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Wind-up before spinning' })).toBeNull();
  });

  it('offers a section reset only when something changed', () => {
    const onReset = vi.fn();
    const { rerender } = render(section('', false, onReset));
    expect(screen.queryByRole('button', { name: 'Reset Motion to defaults' })).toBeNull();
    rerender(section('', true, onReset));
    fireEvent.click(screen.getByRole('button', { name: 'Reset Motion to defaults' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});

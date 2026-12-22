import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { expectNoA11yViolations } from '../test/axe.js';
import { COMPONENT_STATES } from '../test/component-states.js';
import * as components from './index.js';
import { GlassCard, PillButton, Spinner, Toggle } from './index.js';

const cases = Object.entries(COMPONENT_STATES).flatMap(([name, states]) =>
  Object.entries(states).map(([state, element]) => ({ name, state, element })),
);

it('covers every component exported by index.ts', () => {
  expect(Object.keys(COMPONENT_STATES).sort()).toEqual(Object.keys(components).sort());
});

describe.each(cases)('$name, $state', ({ element }) => {
  it('has no axe violations', async () => {
    const { container } = render(element);
    await expectNoA11yViolations(container);
  });

  // Classes only: jsdom has no layout. Real sizes are checked in the browser (docs/quality.md).
  it('gives every control the focus ring and the 56 px touch target', () => {
    const { container } = render(element);
    for (const control of container.querySelectorAll('button, a, input, select, textarea')) {
      // The slider has both in slider.css.
      if (control.classList.contains('hd-slider')) continue;
      expect(control).toHaveClass(
        'focus-visible:outline-2',
        'focus-visible:outline-text-accent',
        'before:h-(--touch-target)',
        'before:w-[max(100%,var(--touch-target))]',
      );
    }
  });
});

describe('loading is told by text, not only by the spinner', () => {
  it('shows the label of a standalone spinner when motion is reduced', () => {
    render(<Spinner label="Carregando agenda" />);
    expect(screen.getByText('Carregando agenda')).toHaveClass(
      'sr-only',
      'motion-reduce:not-sr-only',
    );
  });

  it('shows the text of a busy card when motion is reduced', () => {
    const { rerender } = render(<GlassCard busy />);
    expect(screen.getByRole('status')).toHaveClass('sr-only', 'motion-reduce:not-sr-only');
    rerender(<GlassCard busy busyLabel={null} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('adds the text to a loading button, visible when motion is reduced and not dimmed', () => {
    const { rerender } = render(<PillButton loading>Salvar</PillButton>);
    const button = screen.getByRole('button', { name: 'Salvar (carregando)' });
    expect(button).toHaveClass('disabled:opacity-100!');
    expect(screen.getByText('(carregando)')).toHaveClass('sr-only', 'motion-reduce:not-sr-only');
    rerender(
      <PillButton loading loadingLabel="enviando">
        Salvar
      </PillButton>,
    );
    expect(screen.getByRole('button', { name: 'Salvar (enviando)' })).toBeInTheDocument();
    rerender(<PillButton>Salvar</PillButton>);
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
  });

  it('describes a pending toggle, keeping the description of the caller', () => {
    const toggle = (pending: boolean) => (
      <>
        <Toggle
          label="Luz"
          checked
          pending={pending}
          onCheckedChange={() => undefined}
          aria-describedby="room"
        />
        <p id="room">Sala</p>
      </>
    );
    const { rerender } = render(toggle(true));
    expect(screen.getByRole('switch', { name: 'Luz' })).toHaveAccessibleDescription(
      'Sala Enviando',
    );
    rerender(toggle(false));
    expect(screen.getByRole('switch', { name: 'Luz' })).toHaveAccessibleDescription('Sala');
  });
});

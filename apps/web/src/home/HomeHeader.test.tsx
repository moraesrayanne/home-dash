import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoA11yViolations } from '../test/axe.js';
import { Header } from '../layout/Header.js';
import { ClockBlock, GreetingBlock } from './HomeHeader.js';

// America/Sao_Paulo is UTC-3 all year (no DST since 2019).
const at = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('clock', () => {
  it('shows the time in America/Sao_Paulo, never the device zone', () => {
    at('2026-12-14T12:30:00Z'); // 09:30 in Sao Paulo
    render(<ClockBlock />);
    expect(screen.getByText('09:30')).toBeInTheDocument();
  });

  it('updates by itself at each minute boundary, without reload', () => {
    at('2026-12-14T12:30:20Z');
    render(<ClockBlock />);
    expect(screen.getByText('09:30')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(39_000));
    expect(screen.getByText('09:30')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1_000));
    expect(screen.getByText('09:31')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText('09:32')).toBeInTheDocument();
  });

  it('keeps a single timer and clears it on unmount', () => {
    at('2026-12-14T12:30:20Z');
    const { unmount } = render(<ClockBlock />);
    expect(vi.getTimerCount()).toBe(1);
    act(() => vi.advanceTimersByTime(5 * 60_000));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('refreshes when the page becomes visible again', () => {
    at('2026-12-14T12:30:00Z');
    render(<ClockBlock />);
    at('2026-12-14T12:50:00Z'); // timers were throttled while hidden
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByText('09:50')).toBeInTheDocument();
  });

  it('is not an aria-live region', () => {
    at('2026-12-14T12:30:00Z');
    const { container } = render(<Header />);
    expect(
      container
        .querySelector('[data-slot="clock"]')!
        .querySelector('[aria-live], [role="timer"], [role="status"]'),
    ).toBeNull();
  });
});

describe('greeting and date', () => {
  it.each([
    ['2026-12-14T07:59:00Z', 'Boa noite.'], // 04:59
    ['2026-12-14T08:00:00Z', 'Bom dia.'], // 05:00
    ['2026-12-14T14:59:00Z', 'Bom dia.'], // 11:59
    ['2026-12-14T15:00:00Z', 'Boa tarde.'], // 12:00
    ['2026-12-14T20:59:00Z', 'Boa tarde.'], // 17:59
    ['2026-12-14T21:00:00Z', 'Boa noite.'], // 18:00
  ])('at %s says %s', (iso, text) => {
    at(iso);
    render(<GreetingBlock />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('changes the greeting on its own when the period turns', () => {
    at('2026-12-14T07:59:30Z'); // 04:59:30
    render(<GreetingBlock />);
    expect(screen.getByText('Boa noite.')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getByText('Bom dia.')).toBeInTheDocument();
  });

  it('shows weekday and full date, and rolls over at midnight in Sao Paulo', () => {
    at('2026-12-15T02:59:30Z'); // Monday 23:59:30 in Sao Paulo (already Tuesday in UTC)
    render(<GreetingBlock />);
    expect(screen.getByText('Segunda-feira, 14 de dezembro de 2026')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(30_000));
    expect(screen.getByText('Terça-feira, 15 de dezembro de 2026')).toBeInTheDocument();
  });

  it('adds the name only when one is given', () => {
    at('2026-12-14T12:30:00Z');
    const { rerender } = render(<GreetingBlock name="Ana" />);
    expect(screen.getByText('Bom dia, Ana.')).toBeInTheDocument();
    rerender(<GreetingBlock />);
    expect(screen.getByText('Bom dia.')).toBeInTheDocument();
  });
});

describe('accessibility', () => {
  it('has no axe violations and keeps the header as the banner landmark', async () => {
    at('2026-12-14T12:30:00Z');
    vi.useRealTimers();
    const { container } = render(<Header />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
    await expectNoA11yViolations(container);
  });
});

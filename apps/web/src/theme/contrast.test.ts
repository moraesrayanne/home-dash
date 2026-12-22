import { describe, expect, it } from 'vitest';
import { colors } from './tokens.ts';

type Rgba = [number, number, number, number];

function parse(value: string): Rgba {
  if (value.startsWith('#')) {
    const n = Number.parseInt(value.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = /rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)/.exec(value);
  if (!m) throw new Error(`Unsupported color: ${value}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}

function over(top: Rgba, bottom: Rgba): Rgba {
  const a = top[3];
  return [
    top[0] * a + bottom[0] * (1 - a),
    top[1] * a + bottom[1] * (1 - a),
    top[2] * a + bottom[2] * (1 - a),
    1,
  ];
}

function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function ratio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// axe cannot compute color-contrast in jsdom (no layout, no gradients), so the
// contrast rule is checked here, on the tokens. The surface is the lightest
// base of the screen (bottom of the gradient) under a glass card. The glow
// peaks of the background are lighter and are NOT covered: see docs/design/theme.md.
const surface = over(parse(colors['white-a07']), parse(colors['bg-bottom']));

describe('text contrast (WCAG AA, 4.5:1) on the base glass surface', () => {
  it.each([
    'text-primary',
    'text-secondary',
    'text-soft',
    'text-chip',
    'text-nav',
    'text-accent',
    'danger-text',
    'danger-text-soft',
    'success-text',
    'warn',
    'info-icon',
  ] as const)('%s', (token) => {
    expect(ratio(parse(colors[token]), surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('text-on-accent on the hero gradient end', () => {
    const hero = over(parse(colors['hero-to']), parse(colors['bg-bottom']));
    expect(ratio(parse(colors['text-on-accent']), hero)).toBeGreaterThanOrEqual(4.5);
  });

  it('text-on-white on the white play button', () => {
    expect(ratio(parse(colors['text-on-white']), [255, 255, 255, 1])).toBeGreaterThanOrEqual(4.5);
  });
});

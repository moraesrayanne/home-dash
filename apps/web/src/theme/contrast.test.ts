// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Theme } from '@hd/shared';
import { barColor } from '../home/cards/seu-dia/event-color.ts';
import { themeColors, themes } from './tokens.ts';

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

describe.each(Object.keys(themes) as Theme[])('theme %s', (theme) => {
  const colors = themeColors(theme);

  // axe cannot compute color-contrast in jsdom (no layout, no gradients), so the
  // contrast rule is checked here, on the tokens. Two backgrounds are measured,
  // both under a glass card (white-a07): the lightest base of the screen (bottom
  // of the gradient) and the peak of each background glow (glow color composed on
  // the bottom of the gradient, which is the lightest part of the base). The
  // decorative blobs are blurred and stacked over the glows; they are not a
  // background the design places text on, so they are not measured (see docs/design/theme.md).
  const glass = parse(colors['white-a07']);
  const base = parse(colors['bg-bottom']);

  const backgrounds = {
    'base surface': over(glass, base),
    'glow-1 peak': over(glass, over(parse(colors['bg-glow-1']), base)),
    'glow-2 peak': over(glass, over(parse(colors['bg-glow-2']), base)),
    'glow-3 peak': over(glass, over(parse(colors['bg-glow-3']), base)),
  } as const;

  // Body text and informative text: WCAG AA, 4.5:1. The design has no "large text"
  // exemption for these tokens, and info-icon is also used as small text/icon, so
  // it is measured at 4.5:1 too (stricter than the 3:1 allowed for icons).
  const textTokens = [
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
    'warn-icon',
    'info-icon',
  ] as const;

  describe.each(Object.entries(backgrounds))(
    'text contrast (WCAG AA, 4.5:1) on %s',
    (_name, bg) => {
      it.each(textTokens)('%s', (token) => {
        expect(ratio(parse(colors[token]), bg)).toBeGreaterThanOrEqual(4.5);
      });
    },
  );

  // Text over a state fill, as the base components pair them. The fill lightens the background, so a
  // text token that passes on the glass can still fail here.
  const filledPairs = [
    ['text-chip', 'ink-a55', 'Chip neutral'],
    ['danger-text', 'danger-fill-18', 'Chip danger'],
    ['warn', 'warn-fill', 'Chip and InlineAlert warn'],
    ['success-text', 'success-fill-16', 'Chip success'],
    ['danger-text-soft', 'danger-fill-14', 'InlineAlert danger'],
    ['text-primary', 'white-a06', 'PillButton secondary'],
    ['text-primary', 'white-a12', 'PillButton secondary, hover'],
    ['text-primary', 'accent-fill-primary', 'PillButton primary'],
    ['text-on-accent', 'accent-fill-nav', 'active tab'],
  ] as const;

  describe.each(Object.entries(backgrounds))('text over a fill (4.5:1) on %s', (_name, bg) => {
    it.each(filledPairs)('%s over %s (%s)', (text, fill) => {
      expect(ratio(parse(colors[text]), over(parse(colors[fill]), bg))).toBeGreaterThanOrEqual(4.5);
    });

    it('text-primary over the hover of the primary PillButton (accent-blue at 50%)', () => {
      const [r, g, b] = parse(colors['accent-blue']);
      const hover = over([r, g, b, 0.5], bg);
      expect(ratio(parse(colors['text-primary']), hover)).toBeGreaterThanOrEqual(4.5);
    });
  });

  // WCAG 1.4.11: what identifies a control or its focus needs 3:1.
  describe.each(Object.entries(backgrounds))('non-text contrast (3:1) on %s', (_name, bg) => {
    it.each(['text-accent', 'star', 'danger-icon', 'success-icon'] as const)('%s', (token) => {
      expect(ratio(parse(colors[token]), bg)).toBeGreaterThanOrEqual(3);
    });
  });

  // The border is what tells where a text field is. It is drawn over the field's own fill (ink-a50)
  // and must stand out from the card outside and from the fill inside.
  describe.each(Object.entries(backgrounds))('text field border (3:1) on %s', (_name, bg) => {
    const fill = over(parse(colors['ink-a50']), bg);
    const border = over(parse(colors['white-a60']), fill);

    it('against the card', () => {
      expect(ratio(border, bg)).toBeGreaterThanOrEqual(3);
    });

    it('against the fill of the field', () => {
      expect(ratio(border, fill)).toBeGreaterThanOrEqual(3);
    });
  });

  // The box of an open task has no fill: its border alone shows the control.
  describe.each(Object.entries(backgrounds))('task box border (3:1) on %s', (_name, bg) => {
    it('against the card', () => {
      expect(ratio(over(parse(colors['white-a60']), bg), bg)).toBeGreaterThanOrEqual(3);
    });
  });

  // Bar of an event, in the colour of its calendar in Google, which can be any.
  describe('calendar colours', () => {
    const worst = Object.values(backgrounds);
    // The palette of Google Calendar, and the extremes.
    const google =
      '#795548 #e67c73 #d50000 #f4511e #ef6c00 #f09300 #009688 #0b8043 #7cb342 #c0ca33 #e4c441 #f6bf26 #33b679 #039be5 #4285f4 #3f51b5 #7986cb #b39ddb #616161 #a79b8e #ad1457 #d81b60 #8e24aa #9e69af #000000 #0000ff #ffffff';

    it.each(google.split(' '))('%s stands out from the card (3:1)', (hex) => {
      for (const bg of worst) {
        expect(ratio(parse(barColor(hex)), bg)).toBeGreaterThanOrEqual(3);
      }
    });

    it.each(['cat-work', 'cat-health', 'cat-personal', 'cat-family'] as const)(
      '%s of the design does not change',
      (token) => {
        expect(parse(barColor(colors[token]))).toEqual(parse(colors[token]));
      },
    );
  });

  // `stale-data` (theme.css) fades the last data while there is no connection. Same rule: 4.5:1.
  describe('last data without a connection (stale-data)', () => {
    const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
    const rule = /@utility stale-data \{([^}]*)\}/.exec(css)?.[1] ?? '';
    const s = Number(/filter: saturate\(([\d.]+)\);/.exec(rule)?.[1]);

    // Matrix of the CSS filter `saturate()` (Filter Effects, 8.4).
    const faded = ([r, g, b, a]: Rgba): Rgba => {
      const gray = (1 - s) * (0.213 * r + 0.715 * g + 0.072 * b);
      return [gray + s * r, gray + s * g, gray + s * b, a];
    };

    it('fades by color and by the glass, never by opacity', () => {
      expect(s).toBeGreaterThan(0);
      expect(rule).toContain('--glass-bg: var(--color-ink-a50)');
      expect(rule).not.toContain('opacity');
    });

    const sunk = Object.entries({
      base,
      'glow-1 peak': over(parse(colors['bg-glow-1']), base),
      'glow-2 peak': over(parse(colors['bg-glow-2']), base),
      'glow-3 peak': over(parse(colors['bg-glow-3']), base),
    }).map(([name, bg]) => [name, over(faded(parse(colors['ink-a50'])), bg)] as const);

    it.each(sunk)('keeps every text readable on %s', (_name, bg) => {
      for (const token of textTokens) {
        expect(ratio(faded(parse(colors[token])), bg), token).toBeGreaterThanOrEqual(4.5);
      }
      for (const [text, fill, name] of filledPairs) {
        const filled = over(faded(parse(colors[fill])), bg);
        expect(ratio(faded(parse(colors[text])), filled), name).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  // The weather card tints its glass by the condition. Its place on the screen is fixed, so the real
  // pixels behind each text were measured in the browser (docs/quality.md). Here, the part that
  // covers the whole card: the start of the diagonal gradient, over the lightest base.
  describe('weather card', () => {
    const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
    const looks = [...css.matchAll(/--weather-bg-(\w+):([^;]+);/g)]
      .map(
        ([, look, value]) =>
          [look!, /linear-gradient\(\s*160deg,\s*(rgb\([^)]+\))/.exec(value!)?.[1]] as const,
      )
      .filter(([, start]) => start !== undefined);

    it('has a background for each look (snow reuses the fog)', () => {
      expect(looks).toHaveLength(9);
      expect(css).toContain('--weather-bg-snow: var(--weather-bg-fog);');
    });

    it.each(looks)('%s: every text of the card is readable', (_look, start) => {
      const bg = over(parse(start!), base);
      for (const token of ['text-primary', 'text-on-accent', 'white-a85', 'warn'] as const) {
        expect(ratio(over(parse(colors[token]), bg), bg), token).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  describe('other pairs', () => {
    // The highlight of Seu dia. The start is darker than in the design, which reached about 4:1.
    it.each(Object.entries(backgrounds))(
      'text-on-hero on the hero gradient, on %s',
      (_name, bg) => {
        for (const end of ['hero-from', 'hero-to'] as const) {
          const hero = over(parse(colors[end]), bg);
          expect(ratio(parse(colors['text-on-hero']), hero), end).toBeGreaterThanOrEqual(4.5);
        }
      },
    );

    it('the mark over a full accent, and the check of a done task (3:1)', () => {
      const mark = parse(colors['text-on-accent-solid']);
      expect(ratio(mark, parse(colors.accent))).toBeGreaterThanOrEqual(3);
      const check = parse(colors['text-on-accent']);
      expect(ratio(check, parse(colors['accent-blue']))).toBeGreaterThanOrEqual(3);
    });

    it('text-on-white on the white play button', () => {
      expect(ratio(parse(colors['text-on-white']), [255, 255, 255, 1])).toBeGreaterThanOrEqual(4.5);
    });
  });
});

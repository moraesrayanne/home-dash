// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { colors, fonts, radius, shadow, text, themes, themeVars, tokens } from './tokens.ts';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

/** Reads `--name: value;` declarations from theme.css, normalized like the TS values. */
function declared(name: string): string | undefined {
  const match = new RegExp(`^\\s*--${name}:\\s*(.+?);`, 'm').exec(css);
  return match?.[1];
}

describe('design tokens', () => {
  it('has the design anchors (accent, text, background and card radius)', () => {
    expect(colors.accent).toBe('#4f93ff');
    expect(colors['text-primary']).toBe('#f2f5fa');
    expect(colors['bg-top']).toBe('#050b1a');
    expect(colors['bg-bottom']).toBe('#0a1a3a');
    expect(radius.card).toBe('28px');
    expect(tokens.screen).toEqual({ width: 1280, height: 800 });
    expect(tokens.touchTarget).toBe(56);
  });

  // DS_03 lists 31; body-on-card and caption-time only differ from body and caption by color
  // and tabular numbers, so they are utilities on top of those two, not separate styles.
  it('has the type styles of DS_03', () => {
    expect(Object.keys(text)).toHaveLength(29);
  });

  it('has no external shadows, only rings', () => {
    for (const value of Object.values(shadow)) {
      expect(value).toMatch(/^(inset )?0 0 0 \d/);
    }
  });

  it.each([
    ['color', colors],
    ['font', fonts],
    ['radius', radius],
    ['shadow', shadow],
  ] as const)('keeps every %s token in sync with theme.css', (prefix, group) => {
    for (const [name, value] of Object.entries(group)) {
      expect(declared(`${prefix}-${name}`), `${prefix}-${name}`).toBe(value);
    }
  });

  it.each(['floresta', 'noite'] as const)('keeps the theme %s in sync with theme.css', (theme) => {
    const block = new RegExp(`:root\\[data-theme='${theme}'\\] \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    const inCss = [...block.matchAll(/--color-([\w-]+): (.+?);/g)].map((m) => [m[1], m[2]]);
    expect(Object.fromEntries(inCss)).toEqual(themes[theme]);
  });

  it('gives a miniature every color that some theme changes', () => {
    const names = (['azul', 'floresta', 'noite'] as const).map((t) => Object.keys(themeVars(t)));
    expect(names[1]).toEqual(names[0]);
    expect(names[2]).toEqual(names[0]);
    expect(themeVars('azul')['--color-accent']).toBe(colors.accent);
  });

  it('keeps every type style in sync with theme.css', () => {
    const fields = {
      size: '',
      lineHeight: '--line-height',
      letterSpacing: '--letter-spacing',
      fontWeight: '--font-weight',
    } as const;
    for (const [name, style] of Object.entries(text)) {
      for (const [field, suffix] of Object.entries(fields)) {
        const value = style[field as keyof typeof style];
        expect(declared(`text-${name}${suffix}`), `text-${name}${suffix}`).toBe(String(value));
      }
    }
  });
});

// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = new URL('../', import.meta.url);
const css = readFileSync(new URL('theme/theme.css', src), 'utf8');

describe('reduced motion', () => {
  // jsdom does not apply media queries: this guards the rule, the browser check proves it.
  it('ends every CSS animation and transition, including pseudo-elements', () => {
    const rule =
      /@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*\*::before,\s*\*::after \{([^}]*)\}/.exec(
        css,
      )?.[1];
    for (const declaration of [
      'animation-duration: 0.001ms !important',
      'animation-delay: 0s !important',
      'animation-iteration-count: 1 !important',
      'transition-duration: 0.001ms !important',
      'transition-delay: 0s !important',
      'scroll-behavior: auto !important',
    ]) {
      expect(rule).toContain(declaration);
    }
  });

  it('has no motion driven by JavaScript, which the CSS rule does not reach', () => {
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter(
      (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
    );
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((file) =>
      /\.animate\(|requestAnimationFrame|startViewTransition|behavior: ['"]smooth/.test(
        readFileSync(new URL(file.replaceAll('\\', '/'), src), 'utf8'),
      ),
    );
    // A file that needs one must check prefers-reduced-motion, have its own test, and be excluded here.
    expect(offenders).toEqual([]);
  });
});

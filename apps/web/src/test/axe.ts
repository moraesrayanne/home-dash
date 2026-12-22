import axe from 'axe-core';
import { expect } from 'vitest';

// Fails with the list of violations. color-contrast needs real layout, which jsdom lacks; the
// token colors are covered by theme/contrast.test.ts.
export async function expectNoA11yViolations(container: Element) {
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(result.violations).toEqual([]);
}

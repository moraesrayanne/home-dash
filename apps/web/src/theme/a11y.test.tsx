import { render } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { App } from '../App.tsx';

describe('provisional page accessibility', () => {
  it('has no axe violations', async () => {
    const { container, findByText } = render(<App />);
    await findByText('Seu dia');
    // color-contrast needs real layout; it is covered by contrast.test.ts on the tokens.
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});

import { render } from '@testing-library/react';
import axe from 'axe-core';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { App } from '../App.tsx';
import { server } from '../test/server.ts';

describe('provisional page accessibility', () => {
  it('has no axe violations', async () => {
    server.use(
      http.get('*/api/health', () => HttpResponse.json({ status: 'ok', version: '1.0.0' })),
    );
    const { container, findByText } = render(<App />);
    await findByText(/Servidor: ok/);
    // color-contrast needs real layout; it is covered by contrast.test.ts on the tokens.
    const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});

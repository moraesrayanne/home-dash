import { render, screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { App } from './App.js';
import { server } from './test/server.js';

describe('App', () => {
  it('shows the server health returned by /api/health', async () => {
    server.use(
      http.get('*/api/health', () => HttpResponse.json({ status: 'ok', version: '1.2.3' })),
    );
    render(<App />);
    expect(screen.getByText('Verificando o servidor...')).toBeInTheDocument();
    expect(await screen.findByText(/Servidor: ok \(versão 1\.2\.3\)/)).toBeInTheDocument();
  });

  it('shows an error when the server is unreachable', async () => {
    server.use(http.get('*/api/health', () => HttpResponse.error()));
    render(<App />);
    expect(await screen.findByText('Servidor indisponível.')).toBeInTheDocument();
  });
});

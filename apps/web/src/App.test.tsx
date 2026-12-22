import { fireEvent, render, screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';
import { createAppRouter, createTestHistory } from './router.js';
import { server } from './test/server.js';

function renderAt(path: string, onViewChange = vi.fn()) {
  const router = createAppRouter(createTestHistory(path));
  render(<App router={router} onViewChange={onViewChange} />);
  return { router, onViewChange };
}

const tabBar = () => screen.findByRole('navigation', { name: 'Telas do painel' });

beforeEach(() => {
  server.use(http.get('*/api/health', () => HttpResponse.json({ status: 'ok', version: '1.2.3' })));
});

describe('Início (provisional screen)', () => {
  it('shows the server health returned by /api/health', async () => {
    renderAt('/');
    expect(await screen.findByText('Verificando o servidor...')).toBeInTheDocument();
    expect(await screen.findByText(/Servidor: ok \(versão 1\.2\.3\)/)).toBeInTheDocument();
  });

  it('shows an error when the server is unreachable', async () => {
    server.use(http.get('*/api/health', () => HttpResponse.error()));
    renderAt('/');
    expect(await screen.findByText('Servidor indisponível.')).toBeInTheDocument();
  });
});

describe('tab bar', () => {
  it('has the five tabs, in order, each a link to its route', async () => {
    renderAt('/');
    const links = within(await tabBar()).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Início', '/'],
      ['Agenda', '/agenda'],
      ['Casa', '/casa'],
      ['PC', '/pc'],
      ['Fotos', '/fotos'],
    ]);
  });

  it.each([
    ['/', 'Início'],
    ['/agenda', 'Agenda'],
    ['/casa', 'Casa'],
    ['/pc', 'PC'],
    ['/fotos', 'Fotos'],
  ])('marks only the active tab with aria-current at %s', async (path, label) => {
    renderAt(path);
    const links = within(await tabBar()).getAllByRole('link');
    const current = links.filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual([label]);
    // Active tab is marked by more than color: it has an icon and its text.
    expect(current[0]?.querySelector('svg')).not.toBeNull();
  });

  it('switches screens by touch without reloading the page', async () => {
    const { router } = renderAt('/');
    const nav = await tabBar();
    const marker = document.createElement('i');
    document.body.append(marker); // would be wiped by a full reload
    fireEvent.click(within(nav).getByRole('link', { name: 'Agenda' }));
    expect(await screen.findByRole('heading', { name: 'Agenda' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/agenda');
    expect(marker.isConnected).toBe(true);
    expect(within(nav).getByRole('link', { name: 'Agenda' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    marker.remove();
  });

  it('is reachable by keyboard: every tab is a focusable link in tab order', async () => {
    renderAt('/');
    for (const link of within(await tabBar()).getAllByRole('link')) {
      link.focus();
      expect(link).toHaveFocus();
      expect(link).toHaveAttribute('href');
      expect(link.tabIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it('guarantees the touch target of 56 px (--touch-target) on every tab', async () => {
    renderAt('/');
    for (const link of within(await tabBar()).getAllByRole('link')) {
      expect(link.className).toContain('h-(--touch-target)');
      expect(link.className).toContain('min-w-(--touch-target)');
    }
  });
});

describe('view.changed reporting', () => {
  it('reports the first screen and every change', async () => {
    const { onViewChange } = renderAt('/casa');
    await tabBar();
    expect(onViewChange).toHaveBeenLastCalledWith('casa');

    fireEvent.click(screen.getByRole('link', { name: 'PC' }));
    await screen.findByRole('heading', { name: 'PC' });
    expect(onViewChange).toHaveBeenLastCalledWith('pc');
    expect(onViewChange.mock.calls.map(([view]) => view)).toEqual(['casa', 'pc']);
  });
});

describe('layout', () => {
  it('renders the header with the reserved slots and one main landmark', async () => {
    const { container } = render(<App router={createAppRouter(createTestHistory('/pc'))} />);
    await tabBar();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="greeting"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="clock"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="connection"]')).not.toBeNull();
    expect(screen.getAllByRole('main')).toHaveLength(1);
  });
});

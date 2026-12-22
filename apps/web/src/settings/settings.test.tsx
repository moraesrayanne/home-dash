import { apiError, type AuthState, CONNECTIONS_PATH, type GoogleStatus } from '@hd/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Root } from '../Root.js';
import { createAppRouter, createTestHistory } from '../router.js';
import { expectNoA11yViolations } from '../test/axe.js';
import { server } from '../test/server.js';
import { OFFLINE_AFTER_MS } from '../ws/client.js';
import { createWsClient } from '../ws/index.js';
import { SETTINGS_PATHS } from './paths.js';

class FakeSocket {
  static last: FakeSocket;
  static refuse = false;
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    FakeSocket.last = this;
    if (FakeSocket.refuse) setTimeout(() => this.close(), 1);
  }
  send() {}
  close() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
  connect(status: GoogleStatus) {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
    const payload = {
      connections: { google: { status } },
      tasks: { status: 'ok', fetchedAt: 1, data: [{ id: 'a', title: 'Regar', done: false }] },
    };
    this.onmessage?.({
      data: JSON.stringify({ type: 'snapshot', payload, ts: 1 }),
    } as MessageEvent);
  }
}

const STATE: AuthState = {
  authenticated: true,
  session: { deviceLabel: 'Teste', createdAt: 1, lastSeen: 1, expiresAt: 2 },
};
let logouts: number;
let logoutAnswer: () => Response;
let healthAnswer: () => Response;

beforeEach(() => {
  FakeSocket.refuse = false;
  logouts = 0;
  logoutAnswer = () => new HttpResponse(null, { status: 204 });
  healthAnswer = () => HttpResponse.json({ status: 'ok', version: '1.2.3' });
  server.use(
    http.get('/api/auth/me', () =>
      FakeSocket.refuse ? HttpResponse.error() : HttpResponse.json(STATE),
    ),
    http.post('/api/auth/login', () => HttpResponse.json(STATE)),
    http.post('/api/auth/logout', () => {
      logouts += 1;
      return logoutAnswer();
    }),
    http.get('/api/health', () => healthAnswer()),
  );
});
afterEach(() => vi.useRealTimers());

async function open(path: string, status: GoogleStatus = 'connected') {
  const router = createAppRouter(createTestHistory(path));
  const wsClient = createWsClient({ url: 'ws://x/ws', createSocket: () => new FakeSocket() });
  const view = render(<Root router={router} wsClient={wsClient} />);
  await screen.findByRole('navigation', { name: 'Telas do painel' });
  act(() => FakeSocket.last.connect(status));
  return { ...view, router };
}

/** Drops the server and lets the time pass until the panel says so. */
async function serverDown() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  act(() => {
    FakeSocket.refuse = true;
    FakeSocket.last.close();
  });
  await act(() => vi.advanceTimersByTimeAsync(OFFLINE_AFTER_MS));
}

const link = (name: string) => screen.getByRole('link', { name });
const button = (name: string) => screen.getByRole('button', { name });
const heading = (name: string, level = 2) => screen.findByRole('heading', { name, level });
const menu = () => screen.findByRole('navigation', { name: 'Seções das configurações' });

describe('gear', () => {
  it.each(['/', '/agenda', '/casa', '/pc', '/fotos'])('is on %s, 56 px to touch', async (path) => {
    await open(path);
    expect(link('Configurações')).toHaveClass('before:h-(--touch-target)');
    expect(link('Configurações')).not.toHaveAttribute('aria-current');
  });

  it('opens on Aparência, and leads to the Google account in two taps', async () => {
    const { router } = await open('/');
    fireEvent.click(link('Configurações'));
    expect(await heading('Tema')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(SETTINGS_PATHS.aparencia);
    expect(link('Configurações')).toHaveAttribute('aria-current', 'page');
    fireEvent.click(within(await menu()).getByRole('link', { name: 'Conexões' }));
    expect(await screen.findByRole('region', { name: 'Google' })).toHaveTextContent('Conectado');
  });
});

describe('settings screen', () => {
  it.each([
    [SETTINGS_PATHS.aparencia, 'Tema', 'Aparência'],
    [SETTINGS_PATHS.conexoes, 'Conexões', 'Conexões'],
    [SETTINGS_PATHS.sobre, 'Sobre', 'Sobre'],
  ])('opens %s by its address', async (path, title, label) => {
    const { container } = await open(path);
    expect(await heading(title)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([
      'Configurações',
    ]);
    const links = within(await menu()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Aparência', 'Conexões', 'Sobre']);
    const current = links.filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual([label]);
    await waitFor(() =>
      expect(document.title).toBe(`${label} · Configurações · Central Inteligente`),
    );
    await expectNoA11yViolations(container);
  });

  it('shows the theme in use without offering a choice', async () => {
    await open(SETTINGS_PATHS.aparencia);
    const section = await screen.findByRole('region', { name: 'Tema' });
    expect(section).toHaveTextContent('Tema atual · Azul');
    expect(within(section).queryAllByRole('button')).toEqual([]);
    expect(section).not.toHaveTextContent(/Floresta|Noite/);
  });

  it.each([
    ['/agenda', 'Agenda'],
    ['/pc', 'PC'],
  ])('goes back to %s after changing sections', async (path, label) => {
    const { router } = await open(path);
    fireEvent.click(link('Configurações'));
    fireEvent.click(within(await menu()).getByRole('link', { name: 'Sobre' }));
    await heading('Sobre');
    fireEvent.click(link(`Voltar para ${label}`));
    await heading(label, 1);
    expect(router.state.location.pathname).toBe(path);
  });

  it('goes back to the tab of the notice about Google', async () => {
    await open('/casa', 'needs_reauth');
    fireEvent.click(link('Google desconectado. Reconectar'));
    expect(await heading('Conexões')).toBeInTheDocument();
    expect(link('Voltar para Casa')).toHaveAttribute('href', '/casa');
  });

  it('opened by its address, goes back to the Início', async () => {
    await open(SETTINGS_PATHS.sobre);
    await heading('Sobre');
    expect(link('Voltar para Início')).toHaveAttribute('href', '/');
  });
});

describe('focus', () => {
  it('goes to the title on opening, and to the gear on going back', async () => {
    await open('/agenda');
    fireEvent.click(link('Configurações'));
    const title = await heading('Configurações', 1);
    await waitFor(() => expect(title).toHaveFocus());
    link('Voltar para Agenda').focus();
    fireEvent.click(link('Voltar para Agenda'));
    await heading('Agenda', 1);
    await waitFor(() => expect(link('Configurações')).toHaveFocus());
  });

  it('stays on the section or the tab that was chosen', async () => {
    await open(SETTINGS_PATHS.aparencia);
    const about = within(await menu()).getByRole('link', { name: 'Sobre' });
    about.focus();
    fireEvent.click(about);
    await heading('Sobre');
    expect(about).toHaveFocus();
    link('Fotos').focus();
    fireEvent.click(link('Fotos'));
    await heading('Fotos', 1);
    expect(link('Fotos')).toHaveFocus();
  });
});

describe('old address of the accounts', () => {
  it('leads to the section, and leaves nothing to go back to', async () => {
    const { router } = await open(CONNECTIONS_PATH);
    expect(await screen.findByRole('region', { name: 'Google' })).toHaveTextContent('Conectado');
    expect(router.state.location.pathname).toBe(SETTINGS_PATHS.conexoes);
    expect(router.history.length).toBe(1);
  });

  it.each([CONNECTIONS_PATH, SETTINGS_PATHS.conexoes])(
    'keeps the result of the connection when %s asks for the login',
    async (path) => {
      server.use(
        http.get(
          '/api/auth/me',
          () => HttpResponse.json(apiError('UNAUTHORIZED'), { status: 401 }),
          { once: true },
        ),
      );
      const { router } = await openSignedOut(`${path}?google=denied&missing=x&next=//example.com`);
      fireEvent.change(await screen.findByLabelText('Senha'), { target: { value: 'teste' } });
      fireEvent.click(button('Entrar'));
      expect(await screen.findByText('O acesso não foi permitido')).toBeInTheDocument();
      await waitFor(() => expect(router.state.location.href).toBe(SETTINGS_PATHS.conexoes));
    },
  );

  function openSignedOut(path: string) {
    const router = createAppRouter(createTestHistory(path));
    const wsClient = createWsClient({ url: 'ws://x/ws', createSocket: () => new FakeSocket() });
    render(<Root router={router} wsClient={wsClient} />);
    return { router };
  }
});

describe('Sobre', () => {
  it('shows the version and credits the sources', async () => {
    await open(SETTINGS_PATHS.sobre);
    expect(await screen.findByText('1.2.3')).toBeInTheDocument();
    const sources = screen.getByRole('region', { name: 'Fontes de dados' });
    expect(sources).toHaveTextContent('Open-Meteo');
    expect(sources).toHaveTextContent('OpenStreetMap');
  });

  it('says when the version cannot be read', async () => {
    healthAnswer = () => HttpResponse.error();
    await open(SETTINGS_PATHS.sobre);
    expect(await screen.findByText(/não dá para ver a versão agora/)).toBeInTheDocument();
  });

  it('leaves only after confirming, and the next login opens the Início', async () => {
    const { router, container } = await open(SETTINGS_PATHS.sobre);
    await heading('Sobre');
    fireEvent.click(button('Sair'));
    expect(screen.getByText(/Sair mesmo\?/)).toBeInTheDocument();
    await expectNoA11yViolations(container);
    fireEvent.click(button('Cancelar'));
    expect(logouts).toBe(0);

    fireEvent.click(button('Sair'));
    fireEvent.click(button('Sim, sair'));
    const field = await screen.findByLabelText('Senha');
    expect(logouts).toBe(1);
    // She left on purpose: it is not a session that ended.
    expect(screen.queryByText('Sua sessão terminou')).not.toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'teste' } });
    fireEvent.click(button('Entrar'));
    expect(await screen.findByRole('region', { name: 'Seu dia' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it.each([
    ['does not answer', () => HttpResponse.error(), 'O servidor não respondeu'],
    [
      'fails',
      () => HttpResponse.json(apiError('INTERNAL_ERROR'), { status: 500 }),
      'Algo deu errado no servidor',
    ],
  ])('stays in the panel and says so when the server %s', async (_name, answer, text) => {
    logoutAnswer = answer;
    await open(SETTINGS_PATHS.sobre);
    await heading('Sobre');
    fireEvent.click(button('Sair'));
    fireEvent.click(button('Sim, sair'));
    expect(await screen.findByText('Não foi possível sair')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(text))).toBeInTheDocument();
    expect(button('Sim, sair')).toBeEnabled();
  });
});

describe('without the server', () => {
  it('opens, changes sections and goes back, saying what cannot be done', async () => {
    await open('/agenda');
    await serverDown();
    expect(screen.getByRole('main')).toHaveClass('stale-data');
    fireEvent.click(link('Configurações'));
    await heading('Tema');
    // Faded, the theme would show the wrong colors.
    expect(screen.getByRole('main')).not.toHaveClass('stale-data');

    fireEvent.click(within(await menu()).getByRole('link', { name: 'Conexões' }));
    expect(await screen.findByText(/não dá para conectar nem desconectar/)).toBeInTheDocument();
    expect(button('Desconectar')).toBeDisabled();

    fireEvent.click(within(await menu()).getByRole('link', { name: 'Sobre' }));
    expect(await screen.findByText(/não dá para sair agora/)).toBeInTheDocument();
    expect(screen.getByText(/não dá para ver a versão agora/)).toBeInTheDocument();
    expect(button('Sair')).toBeDisabled();

    fireEvent.click(link('Voltar para Agenda'));
    expect(await heading('Agenda', 1)).toBeInTheDocument();
  });

  it('does not trade the panel for an error page: connecting is off', async () => {
    await open(SETTINGS_PATHS.conexoes, 'needs_reauth');
    await screen.findByRole('region', { name: 'Google' });
    expect(button('Reconectar conta')).toBeEnabled();
    await serverDown();
    expect(button('Reconectar conta')).toBeDisabled();
  });

  it('a question already open can be canceled, not confirmed', async () => {
    await open(SETTINGS_PATHS.sobre);
    await heading('Sobre');
    fireEvent.click(button('Sair'));
    await serverDown();
    expect(button('Sim, sair')).toBeDisabled();
    fireEvent.click(button('Cancelar'));
    expect(button('Sair')).toBeDisabled();
  });
});

import {
  apiError,
  type AuthState,
  CONNECTIONS_PATH,
  WEATHER_PATH,
  type WeatherResponse,
} from '@hd/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEEP_ALIVE_MS } from './auth/session.js';
import { UPLOAD_PATH } from './photos/index.js';
import { Root } from './Root.js';
import { createAppRouter, createTestHistory } from './router.js';
import { expectNoA11yViolations } from './test/axe.js';
import { server } from './test/server.js';
import { SETTINGS_PATHS } from './settings/index.js';
import { createWsClient } from './ws/index.js';

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    FakeSocket.all.push(this);
  }
  send() {}
  close() {
    this.drop();
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }
  drop() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}

const PASSWORD = 'uma senha de teste';
const STATE: AuthState = {
  authenticated: true,
  session: { deviceLabel: 'Teste', createdAt: 1, lastSeen: 1, expiresAt: 2 },
};
const ok = () => HttpResponse.json(STATE);
const unauthorized = () => HttpResponse.json(apiError('UNAUTHORIZED'), { status: 401 });

/** What the fake server answers; each test changes it as the story goes. */
let me: () => Response;
let loginAnswer: () => Response;
let loginBodies: unknown[];

beforeEach(() => {
  FakeSocket.all = [];
  me = unauthorized;
  loginAnswer = ok;
  loginBodies = [];
  server.use(
    http.get('/api/auth/me', () => me()),
    http.post('/api/auth/login', async ({ request }) => {
      loginBodies.push(await request.json());
      return loginAnswer();
    }),
  );
});
afterEach(() => vi.useRealTimers());

function renderAt(path = '/') {
  const router = createAppRouter(createTestHistory(path));
  const wsClient = createWsClient({ url: 'ws://x/ws', createSocket: () => new FakeSocket() });
  return { router, ...render(<Root router={router} wsClient={wsClient} />) };
}

const passwordField = () => screen.findByLabelText('Senha');
// The screen focuses the field in an effect, which React may run a moment after the field is in the
// page: finding the field is not enough, wait for the focus itself.
const focusedPasswordField = () =>
  waitFor(() => expect(screen.getByLabelText('Senha')).toHaveFocus());
const tabBar = () => screen.findByRole('navigation', { name: 'Telas do painel' });
const uploadHeading = () => screen.findByRole('heading', { level: 1, name: 'Enviar fotos' });
const enter = () => screen.getByRole('button', { name: /^Entr/ });

async function tryPassword(value = PASSWORD) {
  fireEvent.change(await passwordField(), { target: { value } });
  fireEvent.click(enter());
}

describe('route protection', () => {
  it.each(['/', '/agenda', '/casa', '/pc', '/fotos'])(
    'without a session, %s shows only the login: no tabs, no header, no WebSocket',
    async (path) => {
      renderAt(path);
      expect(await passwordField()).toBeInTheDocument();
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
      expect(screen.queryByRole('banner')).not.toBeInTheDocument();
      expect(FakeSocket.all).toHaveLength(0);
    },
  );

  it('with a session, opens the asked screen directly and connects the WebSocket', async () => {
    me = ok;
    const { router } = renderAt('/agenda');
    await tabBar();
    expect(router.state.location.pathname).toBe('/agenda');
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('the location is only asked for after the login, and never by the photo upload', async () => {
    const getCurrentPosition = vi.fn();
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    const noPosition: WeatherResponse = {
      status: 'error',
      fetchedAt: null,
      data: null,
      cause: 'not_configured',
      simulated: false,
      refreshInMs: 60_000,
    };
    let requests = 0;
    server.use(
      http.post(WEATHER_PATH, () => {
        requests += 1;
        return HttpResponse.json(noPosition);
      }),
    );
    try {
      const { router } = renderAt(UPLOAD_PATH);
      await tryPassword();
      await uploadHeading();
      expect(requests).toBe(0);
      expect(getCurrentPosition).not.toHaveBeenCalled();
      await act(() => router.navigate({ to: '/' }));
      await waitFor(() => expect(getCurrentPosition).toHaveBeenCalledTimes(1));
    } finally {
      localStorage.clear();
      Reflect.deleteProperty(navigator, 'geolocation');
      vi.unstubAllGlobals();
    }
  });

  it('a correct login goes to the Início and connects the WebSocket', async () => {
    const { router } = renderAt('/agenda');
    await tryPassword();
    await tabBar();
    expect(await screen.findByRole('region', { name: 'Seu dia' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    await waitFor(() => expect(FakeSocket.all).toHaveLength(1));
    expect(loginBodies).toEqual([{ password: PASSWORD }]);
  });

  it('a login asked by the upload page opens it, not the Início', async () => {
    const { router } = renderAt(UPLOAD_PATH);
    await tryPassword();
    expect(await uploadHeading()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(UPLOAD_PATH);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('a login asked by the connections page goes back to it', async () => {
    const { router } = renderAt(CONNECTIONS_PATH);
    await tryPassword();
    expect(await screen.findByRole('heading', { name: 'Conexões' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(SETTINGS_PATHS.conexoes);
  });

  it('a session that ends on the upload page comes back to it after the login', async () => {
    me = ok;
    const { router } = renderAt(UPLOAD_PATH);
    await uploadHeading();
    await waitFor(() => expect(FakeSocket.all).toHaveLength(1));
    me = unauthorized;
    act(() => FakeSocket.all[0]!.drop());
    expect(await screen.findByText('Sua sessão terminou')).toBeInTheDocument();
    await tryPassword();
    expect(await uploadHeading()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(UPLOAD_PATH);
  });

  it('a session that ends on a tab goes to the Início after the login', async () => {
    me = ok;
    const { router } = renderAt('/agenda');
    await tabBar();
    await waitFor(() => expect(FakeSocket.all).toHaveLength(1));
    me = unauthorized;
    act(() => FakeSocket.all[0]!.drop());
    await tryPassword();
    expect(await screen.findByRole('region', { name: 'Seu dia' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it.each([
    `/?redirect=${UPLOAD_PATH}`,
    `/agenda?next=https://example.com#${UPLOAD_PATH}`,
    `${UPLOAD_PATH}/outra`,
    `//example.com${UPLOAD_PATH}`,
  ])('never takes the destination from the address: %s goes to the Início', async (path) => {
    const { router } = renderAt(path);
    await tryPassword();
    expect(await screen.findByRole('region', { name: 'Seu dia' })).toBeInTheDocument();
    expect(router.state.location.href).toBe('/');
  });

  it('goes back to the login when the server ends the session, and stops reconnecting', async () => {
    me = ok;
    renderAt();
    await tabBar();
    me = unauthorized;
    act(() => FakeSocket.all[0]!.drop());
    await focusedPasswordField();
    expect(screen.getByText('Sua sessão terminou')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    const attempts = FakeSocket.all.length;
    act(() => void window.dispatchEvent(new Event('online')));
    expect(FakeSocket.all).toHaveLength(attempts);
  });

  it('keeps who is signed in when the server is out of reach', async () => {
    me = ok;
    renderAt();
    await tabBar();
    const asked = vi.fn(() => HttpResponse.error());
    me = asked;
    act(() => FakeSocket.all[0]!.drop());
    await waitFor(() => expect(asked).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(await tabBar()).toBeInTheDocument();
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
  });

  it('renews the login over HTTP twice a day, because the WebSocket cannot', async () => {
    const asked = vi.fn(ok);
    me = asked;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderAt();
    await tabBar();
    asked.mockClear();
    act(() => void vi.advanceTimersByTime(KEEP_ALIVE_MS));
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
    expect(await tabBar()).toBeInTheDocument();
  });

  it('announces the failure at startup in the live region that was already there, under an h1', async () => {
    let fail: (answer: Response) => void = () => undefined;
    server.use(
      http.get('/api/auth/me', () => new Promise<Response>((resolve) => (fail = resolve)), {
        once: true,
      }),
    );
    const { container } = renderAt();
    const region = screen.getByRole('status');
    expect(within(region).getByRole('heading', { level: 1 })).toHaveTextContent('Abrindo o painel');
    await waitFor(() => expect(document.title).toBe('Abrindo o painel · Central Inteligente'));
    await expectNoA11yViolations(container);

    me = () => HttpResponse.error();
    fail(HttpResponse.error());
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sem conexão com o servidor' }),
    ).toBeInTheDocument();
    // The same element, and the only one: a region created with its text is often not read.
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('Sem conexão com o servidor');
    expect(within(region).getByRole('button', { name: 'Tentar agora' })).toBeInTheDocument();
    await waitFor(() =>
      expect(document.title).toBe('Sem conexão com o servidor · Central Inteligente'),
    );
  });

  it('at startup without a server, says so instead of asking for the password, then recovers', async () => {
    me = () => HttpResponse.error();
    const { container } = renderAt();
    expect(await screen.findByText('Sem conexão com o servidor')).toBeInTheDocument();
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
    expect(FakeSocket.all).toHaveLength(0);
    await expectNoA11yViolations(container);
    me = ok;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar agora' }));
    expect(await tabBar()).toBeInTheDocument();
  });

  it('at startup without a server, tries again by itself', async () => {
    me = () => HttpResponse.error();
    renderAt();
    await screen.findByText('Sem conexão com o servidor');
    me = ok;
    expect(
      await screen.findByRole('navigation', { name: 'Telas do painel' }, { timeout: 3000 }),
    ).toBeInTheDocument();
  });
});

describe('login screen', () => {
  it('starts with the focus in the password field and has no accessibility violations', async () => {
    const { container } = renderAt();
    await focusedPasswordField();
    await expectNoA11yViolations(container);
  });

  it('on a wrong password, explains it, marks the field and gives the focus back to it', async () => {
    loginAnswer = unauthorized;
    const { container } = renderAt();
    await tryPassword('errada');
    expect(await screen.findByText('Senha incorreta')).toBeInTheDocument();
    const field = await passwordField();
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(/Senha incorreta/);
    expect(field).toHaveValue('errada'); // kept, so it can be shown and fixed
    // A 401 of the login is not an ended session.
    expect(screen.queryByText('Sua sessão terminou')).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('has its own page title, which changes after the login', async () => {
    renderAt();
    await waitFor(() => expect(document.title).toBe('Entrar no painel · Central Inteligente'));
    await tryPassword();
    await waitFor(() => expect(document.title).toBe('Início · Central Inteligente'));
  });

  it('draws the border of the field with the token measured in contrast.test.ts', async () => {
    renderAt();
    expect(await passwordField()).toHaveClass('border-white-a60');
  });

  it('does not call the server with an empty password', async () => {
    renderAt();
    await passwordField();
    fireEvent.click(enter());
    expect(await screen.findByText('Falta a senha')).toBeInTheDocument();
    expect(await passwordField()).toHaveFocus();
    expect(loginBodies).toEqual([]);
  });

  it('when locked, blocks the button for the time of retry-after and then releases it', async () => {
    loginAnswer = () =>
      HttpResponse.json(apiError('TOO_MANY_REQUESTS'), {
        status: 429,
        headers: { 'retry-after': '90' },
      });
    renderAt();
    await passwordField();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await tryPassword();
    expect(await screen.findByText('Muitas tentativas seguidas')).toBeInTheDocument();
    expect(screen.getByText(/espere 1 min 30 s/)).toBeInTheDocument();
    expect(enter()).toBeDisabled();
    expect(await passwordField()).toHaveFocus();

    // Enter on the keyboard does not get around the lock.
    fireEvent.submit((await passwordField()).closest('form')!);
    expect(loginBodies).toHaveLength(1);

    act(() => void vi.advanceTimersByTime(80_000));
    expect(enter()).toBeDisabled();
    expect(enter()).toHaveTextContent(/Entrar em \d+ s/);

    act(() => void vi.advanceTimersByTime(11_000));
    expect(enter()).toBeEnabled();
    expect(enter()).toHaveTextContent(/^Entrar$/);
    expect(screen.queryByText('Muitas tentativas seguidas')).not.toBeInTheDocument();

    loginAnswer = ok;
    fireEvent.click(enter());
    expect(await tabBar()).toBeInTheDocument();
  });

  it('tells a server out of reach from a wrong password', async () => {
    loginAnswer = () => HttpResponse.error();
    renderAt();
    await tryPassword();
    expect(await screen.findByText('Sem conexão com o servidor')).toBeInTheDocument();
    expect(await passwordField()).not.toHaveAttribute('aria-invalid');
    expect(enter()).toBeEnabled();
  });

  it('shows and hides the password', async () => {
    renderAt();
    const field = await passwordField();
    expect(field).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(field).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar senha' }));
    expect(field).toHaveAttribute('type', 'password');
  });

  it('gives the field and the button the touch target of 56 px (--touch-target)', async () => {
    renderAt();
    expect((await passwordField()).className).toContain('h-(--touch-target)');
    expect(enter().className).toContain('min-h-(--touch-target)');
  });
});

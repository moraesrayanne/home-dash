import {
  apiError,
  CONNECTIONS_PATH,
  CSRF_HEADER,
  GOOGLE_START_PATH,
  type GoogleStatus,
} from '@hd/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.js';
import { createAppRouter, createTestHistory } from '../router.js';
import { expectNoA11yViolations } from '../test/axe.js';
import { server } from '../test/server.js';
import { OFFLINE_AFTER_MS } from '../ws/client.js';
import { createWsClient, WsProvider } from '../ws/index.js';

class FakeSocket {
  static last: FakeSocket;
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    FakeSocket.last = this;
  }
  send() {}
  close() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
  receive(type: string, payload: unknown, ts = 1) {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
    this.onmessage?.({ data: JSON.stringify({ type, payload, ts }) } as MessageEvent);
  }
}

const connections = (status: GoogleStatus) => ({ google: { status } });

async function open(status?: GoogleStatus, path: string = CONNECTIONS_PATH) {
  const router = createAppRouter(createTestHistory(path));
  const wsClient = createWsClient({ url: 'ws://x/ws', createSocket: () => new FakeSocket() });
  const view = render(
    <WsProvider client={wsClient}>
      <App router={router} />
    </WsProvider>,
  );
  await screen.findByRole('main');
  if (status) {
    act(() => FakeSocket.last.receive('snapshot', { connections: connections(status) }));
  }
  return { ...view, router };
}
const update = (status: GoogleStatus) =>
  act(() => FakeSocket.last.receive('connections.updated', connections(status), 2));
const card = () => screen.findByRole('region', { name: 'Google' });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const headerNotice = () => document.querySelector<HTMLElement>('[data-slot="google"]')!;

afterEach(() => vi.useRealTimers());

describe('connections page', () => {
  it('keeps the header and the tabs, and has its own title', async () => {
    await open('disconnected');
    expect(await screen.findByRole('heading', { name: 'Conexões' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Telas do painel' })).toBeInTheDocument();
    expect(document.title).toMatch(/^Conexões/);
  });

  it.each<[GoogleStatus, string, string | null]>([
    ['not_configured', 'Não configurado', null],
    ['disconnected', 'Desconectado', 'Conectar conta'],
    ['connected', 'Conectado', 'Desconectar'],
    ['needs_reauth', 'Precisa reconectar', 'Reconectar conta'],
  ])('shows the state %s', async (status, label, action) => {
    const { container } = await open(status);
    expect(within(await card()).getAllByRole('status')[0]).toHaveTextContent(label);
    const buttons = within(await card()).queryAllByRole('button');
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(action ? [action] : []);
    await expectNoA11yViolations(container);
  });

  it('opens Google through our server, as a page', async () => {
    await open('disconnected');
    await card();
    const form = button('Conectar conta').closest('form')!;
    expect(form).toHaveAttribute('action', GOOGLE_START_PATH);
    expect(form).toHaveAttribute('method', 'get');
  });

  it('says it is loading, and then that the server does not answer', async () => {
    await open();
    expect(await card()).toHaveTextContent('Carregando');
    // Mounted again under fake timers, to let the time pass.
    document.body.innerHTML = '';
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open();
    await act(() => vi.advanceTimersByTimeAsync(OFFLINE_AFTER_MS));
    expect(await card()).toHaveTextContent('Sem resposta do servidor');
  });

  it.each([
    ['google=denied', 'O acesso não foi permitido'],
    ['google=invalid_return', 'Esta tentativa não vale mais'],
    ['google=wrong_address', 'O painel foi aberto por outro endereço'],
    ['google=bad_credentials', 'O Google não reconheceu o servidor'],
    ['google=failed', 'Não foi possível conectar'],
    ['google=missing_permissions&missing=tasks', 'Faltou permitir: ver e editar as tarefas.'],
    [
      'google=missing_permissions&missing=calendar_list.tasks.x',
      'Faltou permitir: ver a lista de agendas e ver e editar as tarefas.',
    ],
  ])('explains the return with %s once, and cleans the address', async (query, text) => {
    const { container, router } = await open('disconnected', `${CONNECTIONS_PATH}?${query}`);
    expect(await card()).toHaveTextContent(text);
    await waitFor(() => expect(router.state.location.searchStr).toBe(''));
    expect(await card()).toHaveTextContent(text);
    await expectNoA11yViolations(container);
  });

  it('ignores an unknown code in the address', async () => {
    await open('disconnected', `${CONNECTIONS_PATH}?google=%3Cb%3Eoi&missing=tasks`);
    expect(await card()).not.toHaveTextContent(/oi|Faltou/);
  });

  it('asks before disconnecting; a double tap cancels', async () => {
    const { container } = await open('connected');
    await card();
    const first = button('Desconectar');
    fireEvent.click(first);
    expect(screen.getByText(/^Desconectar mesmo\?/)).toBeInTheDocument();
    expect(button('Sim, desconectar')).toBeInTheDocument();
    await expectNoA11yViolations(container);
    fireEvent.click(first);
    expect(screen.queryByRole('button', { name: 'Sim, desconectar' })).not.toBeInTheDocument();
    expect(first).toHaveTextContent('Desconectar');
  });

  it('disconnects, and tells when Google did not confirm', async () => {
    let header: string | null = null;
    server.use(
      http.post('/api/connect/google/disconnect', ({ request }) => {
        header = request.headers.get(CSRF_HEADER);
        return HttpResponse.json({ revoked: false });
      }),
    );
    await open('connected');
    await card();
    fireEvent.click(button('Desconectar'));
    fireEvent.click(button('Sim, desconectar'));
    update('disconnected');
    expect(await screen.findByText('Desconectado só no painel')).toBeInTheDocument();
    expect(button('Conectar conta')).toBeInTheDocument();
    expect(header).toBe('1');
  });

  it('stays connected and says so when the server fails', async () => {
    server.use(
      http.post('/api/connect/google/disconnect', () =>
        HttpResponse.json(apiError('INTERNAL_ERROR'), { status: 500 }),
      ),
    );
    await open('connected');
    await card();
    fireEvent.click(button('Desconectar'));
    fireEvent.click(button('Sim, desconectar'));
    expect(await screen.findByText('Não foi possível desconectar')).toBeInTheDocument();
    expect(await card()).toHaveTextContent('Conectado');
  });
});

describe('notice in the header', () => {
  it('shows up on any tab when Google has to be connected again, and leads to the page', async () => {
    const { container } = await open('connected', '/agenda');
    expect(headerNotice()).toHaveTextContent('');
    update('needs_reauth');
    await expectNoA11yViolations(container);
    fireEvent.click(
      within(headerNotice()).getByRole('link', { name: 'Google desconectado. Reconectar' }),
    );
    expect(await screen.findByRole('heading', { name: 'Conexões' })).toBeInTheDocument();
    expect(headerNotice()).toHaveTextContent('');
    update('connected');
    expect(await card()).toHaveTextContent('Conectado');
  });

  it.each<GoogleStatus>(['not_configured', 'disconnected'])('says nothing when %s', async (s) => {
    await open(s, '/');
    expect(headerNotice()).toHaveTextContent('');
  });
});

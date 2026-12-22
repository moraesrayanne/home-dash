import {
  ServerMessageSchema,
  type NoticePayload,
  type ServerMessage,
  type TabletMessage,
  type View,
  parseMessage,
} from '@hd/shared';
import { backoffDelay } from './backoff.js';

/** `connecting`: first attempt. `online`: socket open. `reconnecting`: dropped, retrying. `offline`: down for a while (still retrying). */
export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';

// `notice` is an event, not state: every one must be seen, so it has its own channel (`onNotice`).
export type DataMessage = Exclude<ServerMessage, { type: 'ping' | 'pong' | 'notice' }>;
export type MessagesByType = { [T in DataMessage['type']]?: Extract<DataMessage, { type: T }> };

export type WsClientState = {
  status: ConnectionStatus;
  /** Last message of each type. Kept across drops, so the screens keep their data while reconnecting. */
  messages: MessagesByType;
};

/**
 * Time without a connection until the status becomes `offline` (it keeps retrying). By time, not
 * by number of failures: a refused attempt fails in milliseconds and a lost network may take
 * minutes to. Long enough for the server to restart without the panel calling it an outage.
 */
export const OFFLINE_AFTER_MS = 15_000;
/** The server pings every 15 s and drops after 40 s of silence; the client uses a bit more. */
export const SILENCE_LIMIT_MS = 45_000;

type SocketLike = Pick<WebSocket, 'readyState' | 'send' | 'close'> & {
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
};

export type WsClientOptions = {
  url: string;
  createSocket?: (url: string) => SocketLike;
  random?: () => number;
  now?: () => number;
  onInvalidMessage?: (reason: string, type?: string) => void;
};

type WithoutTime<T> = T extends unknown ? Omit<T, 'ts'> : never;
/** What a screen may ask of the server; the client adds the time. */
export type Command = WithoutTime<
  Exclude<TabletMessage, { type: 'ping' | 'pong' | 'view.changed' }>
>;

const OPEN = 1;

/** Relative `/ws` of the page's own server: the tablet never talks to anything else. */
export function defaultWsUrl(loc: Pick<Location, 'protocol' | 'host'> = window.location): string {
  return `${loc.protocol === 'https:' ? 'wss:' : 'ws:'}//${loc.host}/ws`;
}

export type WsClient = ReturnType<typeof createWsClient>;

export function createWsClient(options: WsClientOptions) {
  const {
    url,
    createSocket = (u) => new WebSocket(u),
    random = Math.random,
    now = Date.now,
    onInvalidMessage,
  } = options;

  let state: WsClientState = { status: 'connecting', messages: {} };
  const listeners = new Set<() => void>();
  const noticeListeners = new Set<(notice: NoticePayload) => void>();
  let socket: SocketLike | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let offlineTimer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let running = false;
  let lastSeen = 0;
  let view: View | undefined;

  const setState = (patch: Partial<WsClientState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  /** False when there is no open connection: nothing was sent, and nothing is kept for later. */
  const sendRaw = (type: string, payload: unknown): boolean => {
    if (socket?.readyState !== OPEN) return false;
    socket.send(JSON.stringify({ type, payload, ts: now() }));
    return true;
  };

  const armWatchdog = () => {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => socket?.close(), SILENCE_LIMIT_MS);
  };

  /** Starts counting towards `offline`, unless it is already counting. */
  const armOffline = () => {
    offlineTimer ??= setTimeout(() => setState({ status: 'offline' }), OFFLINE_AFTER_MS);
  };
  const disarmOffline = () => {
    clearTimeout(offlineTimer);
    offlineTimer = undefined;
  };

  const handleMessage = (event: MessageEvent) => {
    if (typeof event.data !== 'string') return;
    lastSeen = now();
    armWatchdog();
    const parsed = parseMessage(ServerMessageSchema, event.data);
    if (!parsed.ok) {
      onInvalidMessage?.(parsed.reason, parsed.type);
      return;
    }
    const message = parsed.message;
    if (message.type === 'ping') sendRaw('pong', {});
    else if (message.type === 'notice') noticeListeners.forEach((l) => l(message.payload));
    else if (message.type !== 'pong') {
      setState({ messages: { ...state.messages, [message.type]: message } });
    }
  };

  const connect = () => {
    retryTimer = undefined;
    const current = createSocket(url);
    socket = current;
    current.onopen = () => {
      if (socket !== current) return;
      failures = 0;
      disarmOffline();
      lastSeen = now();
      armWatchdog();
      setState({ status: 'online' });
      if (view !== undefined) sendRaw('view.changed', { view });
    };
    current.onmessage = (event) => {
      if (socket === current) handleMessage(event);
    };
    // Browsers always follow an error with a close, so retries are scheduled there only.
    current.onclose = () => {
      if (socket !== current) return;
      socket = null;
      clearTimeout(watchdog);
      if (!running) return;
      failures += 1;
      armOffline();
      setState({ status: state.status === 'offline' ? 'offline' : 'reconnecting' });
      retryTimer = setTimeout(connect, backoffDelay(failures - 1, random));
    };
  };

  /** Tablet woke up or the network came back: do not wait for the backoff, and doubt a silent socket. */
  const wake = () => {
    if (!running) return;
    if (socket === null) {
      clearTimeout(retryTimer);
      connect();
    } else if (socket.readyState === OPEN && now() - lastSeen > SILENCE_LIMIT_MS) {
      socket.close();
    }
  };
  const onVisibility = () => {
    if (document.visibilityState === 'visible') wake();
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Calls `listener` for every `notice` message, none dropped (unlike `messages`, which keeps the last). */
    onNotice(listener: (notice: NoticePayload) => void) {
      noticeListeners.add(listener);
      return () => {
        noticeListeners.delete(listener);
      };
    },
    start() {
      if (running) return;
      running = true;
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('online', wake);
      armOffline();
      connect();
    },
    stop() {
      running = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', wake);
      clearTimeout(retryTimer);
      clearTimeout(watchdog);
      disarmOffline();
      const current = socket;
      socket = null;
      current?.close();
      failures = 0;
      setState({ status: 'connecting' });
    },
    /** Sends a command. False when it could not be sent; true does not mean the server did it. */
    send(command: Command): boolean {
      return sendRaw(command.type, command.payload);
    },
    /** Tells the server which screen is open (also re-sent after every reconnect). */
    reportView(next: View) {
      view = next;
      sendRaw('view.changed', { view: next });
    },
  };
}

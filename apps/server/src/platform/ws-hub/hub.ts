import {
  type AgentMessage,
  type ClientKind,
  type NoticePayload,
  type ServerMessage,
  type ServerMessageType,
  type TabletMessage,
  type View,
  WS_CLOSE,
  createMessage,
  inboundSchemaFor,
  parseMessage,
} from '@hd/shared';

/** The slice of a WebSocket the hub needs. `ws` sockets satisfy it. */
export interface HubSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface HubClient {
  readonly id: number;
  readonly kind: ClientKind;
  /** Current screen of a tablet (`view.changed`); null until it reports one. */
  view: View | null;
}

/** Message types that are only worth sending while a tablet shows a given screen. */
const VIEW_GATED: Partial<Record<ServerMessageType, View>> = { 'pc.metrics': 'pc' };

export interface HubLogger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

export interface WsHubOptions {
  /** Full state of every module, sent as `snapshot` when a tablet connects. Injected by the modules. */
  snapshot?: () => Record<string, unknown> | Promise<Record<string, unknown>>;
  /**
   * Called for each valid message that the hub does not handle itself (commands, agent metrics).
   * The next message of the same client waits for the promise: do not return slow work.
   */
  onMessage?: (client: HubClient, message: TabletMessage | AgentMessage) => void | Promise<void>;
  /** Called after a tablet reports its screen (`view.changed`). Must not throw. */
  onViewChanged?: (client: HubClient, view: View) => void;
  /** Interval between server pings. */
  pingIntervalMs?: number;
  /** A client silent for longer than this is removed. */
  pingTimeoutMs?: number;
  now?: () => number;
  /** Never receives payloads: only ids, kinds and message types. */
  logger?: HubLogger;
}

interface Entry {
  client: HubClient;
  socket: HubSocket;
  lastSeen: number;
}

/**
 * Registry of connected clients, snapshot on connect, broadcast by message type and ping.
 * Authentication of the connection is the caller's job (E3-03).
 */
export class WsHub {
  private readonly entries = new Map<number, Entry>();
  private nextId = 1;
  private timer: NodeJS.Timeout | undefined;
  private readonly opts: Required<Pick<WsHubOptions, 'pingIntervalMs' | 'pingTimeoutMs' | 'now'>> &
    WsHubOptions;

  constructor(options: WsHubOptions = {}) {
    this.opts = {
      pingIntervalMs: 15_000,
      pingTimeoutMs: 40_000,
      now: Date.now,
      ...options,
    };
  }

  get size(): number {
    return this.entries.size;
  }

  clients(kind?: ClientKind): HubClient[] {
    return [...this.entries.values()]
      .map((e) => e.client)
      .filter((c) => kind === undefined || c.kind === kind);
  }

  /** Starts the ping loop. Safe to call twice. */
  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.sweep(), this.opts.pingIntervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Registers a connection; tablets get the snapshot right away. */
  async connect(kind: ClientKind, socket: HubSocket): Promise<HubClient> {
    const client: HubClient = { id: this.nextId++, kind, view: null };
    this.entries.set(client.id, { client, socket, lastSeen: this.opts.now() });
    this.opts.logger?.info({ clientId: client.id, kind }, 'ws client connected');
    if (kind === 'tablet') {
      try {
        const payload = (await this.opts.snapshot?.()) ?? {};
        // The client may have left while the snapshot was being built.
        if (this.entries.has(client.id))
          this.sendTo(client.id, createMessage('snapshot', payload, this.opts.now()));
      } catch (err) {
        this.opts.logger?.warn(
          { clientId: client.id, err: err instanceof Error ? err.message : 'unknown' },
          'ws snapshot failed',
        );
        this.drop(client.id, 1011, 'snapshot failed');
      }
    }
    return client;
  }

  disconnect(client: HubClient): void {
    if (this.entries.delete(client.id)) {
      this.opts.logger?.info({ clientId: client.id, kind: client.kind }, 'ws client disconnected');
    }
  }

  /**
   * Handles one raw frame from a client. Never throws: a bad frame closes that
   * connection only, logging the reason and the message type, not the content.
   */
  async receive(client: HubClient, raw: string): Promise<void> {
    const entry = this.entries.get(client.id);
    if (!entry) return;
    entry.lastSeen = this.opts.now();

    const parsed = parseMessage(inboundSchemaFor(client.kind), raw);
    if (!parsed.ok) {
      this.opts.logger?.warn(
        { clientId: client.id, kind: client.kind, reason: parsed.reason, type: parsed.type },
        'ws message refused',
      );
      this.drop(
        client.id,
        parsed.reason === 'too_large' ? WS_CLOSE.messageTooLarge : WS_CLOSE.invalidMessage,
        parsed.reason === 'too_large' ? 'message too large' : 'invalid message',
      );
      return;
    }

    const message = parsed.message as TabletMessage | AgentMessage;
    switch (message.type) {
      case 'ping':
        this.sendTo(client.id, { type: 'pong', payload: {}, ts: this.opts.now() });
        return;
      case 'pong':
        return;
      case 'view.changed':
        client.view = message.payload.view;
        try {
          this.opts.onViewChanged?.(client, client.view);
        } catch (err) {
          this.opts.logger?.warn(
            { clientId: client.id, err: err instanceof Error ? err.message : 'unknown' },
            'ws view handler failed',
          );
        }
        return;
    }
    try {
      await this.opts.onMessage?.(client, message);
    } catch (err) {
      this.opts.logger?.warn(
        {
          clientId: client.id,
          type: message.type,
          err: err instanceof Error ? err.message : 'unknown',
        },
        'ws message handler failed',
      );
    }
  }

  /** Sends a module update to every tablet that should get it. Returns how many received it. */
  broadcast<T extends Exclude<ServerMessageType, 'snapshot' | 'ping' | 'pong'>>(
    type: T,
    payload: Extract<ServerMessage, { type: T }>['payload'],
  ): number {
    const message = { type, payload, ts: this.opts.now() } as ServerMessage;
    const gate = VIEW_GATED[type];
    let sent = 0;
    for (const { client } of this.entries.values()) {
      if (client.kind !== 'tablet') continue;
      if (gate !== undefined && client.view !== gate) continue;
      if (this.sendTo(client.id, message)) sent++;
    }
    return sent;
  }

  /** Sends a notice to one client only: the answer to something it asked for. */
  notify(client: HubClient, notice: NoticePayload): boolean {
    return this.sendTo(client.id, { type: 'notice', payload: notice, ts: this.opts.now() });
  }

  /** Pings quiet clients and removes the ones that stayed silent too long. */
  sweep(): void {
    const now = this.opts.now();
    for (const [id, entry] of [...this.entries]) {
      if (now - entry.lastSeen > this.opts.pingTimeoutMs) {
        this.opts.logger?.warn({ clientId: id, kind: entry.client.kind }, 'ws ping timeout');
        this.drop(id, WS_CLOSE.pingTimeout, 'ping timeout');
      } else {
        this.sendTo(id, { type: 'ping', payload: {}, ts: now });
      }
    }
  }

  /** Closes every connection (shutdown). */
  closeAll(): void {
    this.stop();
    for (const id of [...this.entries.keys()]) this.drop(id, 1001, 'server shutting down');
  }

  private sendTo(id: number, message: ServerMessage): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;
    try {
      entry.socket.send(JSON.stringify(message));
      return true;
    } catch {
      this.drop(id, 1011, 'send failed');
      return false;
    }
  }

  private drop(id: number, code: number, reason: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    try {
      entry.socket.close(code, reason);
    } catch {
      // already closed
    }
  }
}

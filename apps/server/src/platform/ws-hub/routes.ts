import websocket from '@fastify/websocket';
import { CLIENT_KINDS, type ClientKind, MAX_MESSAGE_BYTES } from '@hd/shared';
import type { AppModule } from '../../app/types.js';
import type { WsHub } from './hub.js';

const isKind = (value: unknown): value is ClientKind => CLIENT_KINDS.includes(value as ClientKind);

/**
 * Mounts `GET /ws`. `?kind=agent` marks the PC agent; anything else is a tablet.
 * No authentication yet: E3-03 puts it in front of this route.
 */
export const wsModule =
  (hub: WsHub): AppModule =>
  async (app) => {
    await app.register(websocket, { options: { maxPayload: MAX_MESSAGE_BYTES } });

    app.get('/ws', { websocket: true }, (socket, request) => {
      const query = request.query as { kind?: unknown };
      const kind: ClientKind = isKind(query.kind) ? query.kind : 'tablet';

      // Messages that arrive while the snapshot is built are queued by chaining.
      const ready = hub.connect(kind, socket);
      let chain: Promise<unknown> = ready;

      socket.on('message', (data, isBinary) => {
        if (isBinary) {
          chain = chain.then(async () => hub.receive(await ready, '\u0000binary'));
          return;
        }
        const raw = data.toString();
        chain = chain.then(async () => hub.receive(await ready, raw));
      });
      socket.on('close', () => {
        void ready.then((client) => hub.disconnect(client));
      });
      socket.on('error', (err) => {
        request.log.warn({ err: err.message }, 'ws socket error');
      });
    });

    hub.start();
    app.addHook('onClose', () => {
      hub.closeAll();
    });
  };

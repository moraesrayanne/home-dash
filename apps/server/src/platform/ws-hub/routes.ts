import websocket from '@fastify/websocket';
import { type ClientKind, MAX_MESSAGE_BYTES } from '@hd/shared';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../../app/errors.js';
import type { AppModule, ZodApp } from '../../app/types.js';
import type { WsHub } from './hub.js';

/** Runs before the upgrade and throws an `AppError` (401/403) to refuse the connection. */
export type WsGuard = (request: FastifyRequest) => void;

export interface WsAuth {
  /** `/ws`: the tablet and the web, with the login cookie. */
  tablet: WsGuard;
  /** `/ws/agent`: the PC agent, with its token. */
  agent: WsGuard;
}

/** Fails closed: with no guards configured nobody connects. */
const DENY: WsGuard = () => {
  throw new AppError('UNAUTHORIZED');
};

/**
 * Mounts `GET /ws` (tablet) and `GET /ws/agent` (PC agent). Each endpoint fixes the client
 * kind, so a client cannot choose it, and each runs its guard before the socket is upgraded.
 */
export const wsModule =
  (hub: WsHub, auth: WsAuth = { tablet: DENY, agent: DENY }): AppModule =>
  async (app) => {
    await app.register(websocket, { options: { maxPayload: MAX_MESSAGE_BYTES } });

    const mount = (path: string, kind: ClientKind, guard: WsGuard) => {
      (app as ZodApp).get(
        path,
        {
          websocket: true,
          onRequest: (request, _reply, done) => {
            try {
              guard(request);
              done();
            } catch (err) {
              done(err as Error);
            }
          },
        },
        (socket, request) => {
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
        },
      );
    };

    mount('/ws', 'tablet', auth.tablet);
    mount('/ws/agent', 'agent', auth.agent);

    hub.start();
    app.addHook('onClose', () => {
      hub.closeAll();
    });
  };

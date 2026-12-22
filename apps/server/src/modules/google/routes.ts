import {
  CONNECTIONS_PATH,
  GOOGLE_START_PATH,
  GoogleDisconnectResponseSchema,
  type GoogleConnectError,
  type GooglePermission,
} from '@hd/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../../app/errors.js';
import type { AppModule } from '../../app/types.js';
import { readCookie } from '../auth/index.js';
import { MissingPermissionsError, type GoogleConnection } from './google-connection.js';
import { GOOGLE_CALLBACK_PATH, GoogleOAuthError } from './google-oauth-client.js';
import { FLOW_TTL_MS, PendingFlows } from './pending-flows.js';

type Guard = (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => void;

export interface GoogleModuleOptions {
  requireSession: Guard;
  /** Whether the login that started a connection still holds. */
  isSessionActive: (sessionId: string) => boolean;
  now?: () => number;
}

/**
 * The session cookie is SameSite=Strict, so the browser does not send it when Google sends the
 * user back. This one is Lax, lasts minutes and only proves that it is the same browser.
 */
export const FLOW_COOKIE = 'hd_google_flow';

/** Google does not know the credentials of the server. */
const BAD_CREDENTIALS_CODES = new Set(['invalid_client', 'unauthorized_client', 'deleted_client']);

/** A parameter sent once. Repeated ones come as a list and are refused. */
const single = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** Always our own page with a fixed code, never something taken from the request. */
const pageWith = (error?: GoogleConnectError, missing: GooglePermission[] = []): string => {
  if (!error) return CONNECTIONS_PATH;
  const params = new URLSearchParams({ google: error });
  if (missing.length > 0) params.set('missing', missing.join('.'));
  return `${CONNECTIONS_PATH}?${params}`;
};

/**
 * Connects and disconnects the Google account (E6-02). The first two routes are opened by the
 * browser as pages, so they always answer with a redirect, also when something goes wrong.
 */
export function googleModule(
  connection: GoogleConnection,
  { requireSession, isSessionActive, now }: GoogleModuleOptions,
): AppModule {
  const flows = new PendingFlows(now);

  const flowCookie = (value: string, maxAgeSeconds: number): string =>
    [
      `${FLOW_COOKIE}=${value}`,
      'Path=/api/connect/google',
      `Max-Age=${maxAgeSeconds}`,
      'HttpOnly',
      'SameSite=Lax',
      ...(connection.client?.publicUrl.startsWith('https:') ? ['Secure'] : []),
    ].join('; ');

  /** Undefined when it worked. */
  const finish = async (
    request: FastifyRequest,
  ): Promise<{ error: GoogleConnectError; missing?: GooglePermission[] } | undefined> => {
    const query = request.query as Record<string, unknown>;
    const state = single(query['state']);
    const browserKey = readCookie(request.headers.cookie, FLOW_COOKIE);
    const flow = state && browserKey ? flows.take(state, browserKey) : undefined;
    if (!flow || !isSessionActive(flow.sessionId)) return { error: 'invalid_return' };

    if (query['error'] !== undefined) {
      return { error: query['error'] === 'access_denied' ? 'denied' : 'failed' };
    }
    const code = single(query['code']);
    if (!code) return { error: 'invalid_return' };

    try {
      await connection.connect(code, flow.codeVerifier);
      return undefined;
    } catch (err) {
      if (err instanceof MissingPermissionsError) {
        return { error: 'missing_permissions', missing: err.missing };
      }
      const reason = err instanceof GoogleOAuthError ? err.code : 'unexpected';
      const errorName = err instanceof Error ? err.name : 'unknown';
      request.log.warn({ provider: 'google', reason, errorName }, 'connection failed');
      return { error: BAD_CREDENTIALS_CODES.has(reason) ? 'bad_credentials' : 'failed' };
    }
  };

  return (app) => {
    // No HEAD version: it would start or use up an attempt.
    app.get(GOOGLE_START_PATH, { exposeHeadRoute: false }, (request, reply) => {
      let refused: Error | undefined;
      requireSession(request, reply, (err) => (refused = err));
      const { client } = connection;
      // Without a login the page asks for it; without credentials it says so.
      if (refused || !request.session || !client) return reply.redirect(pageWith(), 303);

      // Google returns to the configured address, and the cookie only exists in this one.
      if (request.hostname !== new URL(client.publicUrl).hostname) {
        return reply.redirect(pageWith('wrong_address'), 303);
      }
      const { state, browserKey, codeVerifier } = flows.start(request.session.id);
      reply.header('set-cookie', flowCookie(browserKey, FLOW_TTL_MS / 1000));
      return reply.redirect(client.authorizationUrl(state, codeVerifier), 303);
    });

    app.get(GOOGLE_CALLBACK_PATH, { exposeHeadRoute: false }, async (request, reply) => {
      const problem = await finish(request);
      reply.header('set-cookie', flowCookie('', 0));
      return reply.redirect(pageWith(problem?.error, problem?.missing), 303);
    });

    app.post(
      '/api/connect/google/disconnect',
      {
        preHandler: requireSession,
        schema: { response: { 200: GoogleDisconnectResponseSchema } },
      },
      async () => {
        if (!connection.client) throw new AppError('CONFLICT');
        return { revoked: await connection.disconnect() };
      },
    );
  };
}

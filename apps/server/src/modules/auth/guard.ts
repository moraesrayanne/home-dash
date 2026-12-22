import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../../app/errors.js';
import { readCookie, sessionCookie } from './cookies.js';
import { SESSION_COOKIE } from '@hd/shared';
import type { ActiveSession, SessionService } from './session-service.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `requireSession` on a protected route. */
    session?: ActiveSession;
  }
}

/** `true`/`false` force the Secure flag; `auto` sets it when the request came over HTTPS. */
export type SecureCookie = boolean | 'auto';

export function isSecure(mode: SecureCookie, request: FastifyRequest): boolean {
  return mode === 'auto' ? request.protocol === 'https' : mode;
}

export const sessionTokenOf = (request: FastifyRequest): string | undefined =>
  readCookie(request.headers.cookie, SESSION_COOKIE);

/**
 * Reusable guard: `{ preHandler: auth.requireSession }` on a route. Answers 401 without a valid
 * session, otherwise exposes it as `request.session` and renews the cookie when the session
 * was renewed.
 */
export function createRequireSession(sessions: SessionService, secure: SecureCookie) {
  return (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void): void => {
    const token = sessionTokenOf(request);
    const session = sessions.validate(token);
    if (!session || token === undefined) {
      done(new AppError('UNAUTHORIZED'));
      return;
    }
    request.session = session;
    if (session.renewed) {
      reply.header(
        'set-cookie',
        sessionCookie(token, {
          secure: isSecure(secure, request),
          maxAgeSeconds: sessions.cookieMaxAgeSeconds,
        }),
      );
    }
    done();
  };
}

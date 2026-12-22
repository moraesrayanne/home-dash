import {
  AuthStateSchema,
  LoginRequestSchema,
  LogoutAllResponseSchema,
  type AuthState,
} from '@hd/shared';
import { AppError } from '../../app/errors.js';
import type { AppModule } from '../../app/types.js';
import type { AccountService } from './account-service.js';
import { clearedSessionCookie, sessionCookie } from './cookies.js';
import { createRequireSession, isSecure, sessionTokenOf, type SecureCookie } from './guard.js';
import { LoginLimiter } from './login-limiter.js';
import type { ActiveSession, SessionService } from './session-service.js';

export interface AuthOptions {
  accounts: AccountService;
  sessions: SessionService;
  limiter?: LoginLimiter;
  /** Defaults to `auto`: Secure when the request came over HTTPS. */
  secureCookie?: SecureCookie;
}

const DEFAULT_DEVICE_LABEL = 'Dispositivo';

const stateOf = (s: ActiveSession): AuthState => ({
  authenticated: true,
  session: {
    deviceLabel: s.deviceLabel,
    createdAt: s.createdAt,
    lastSeen: s.lastSeen,
    expiresAt: s.expiresAt,
  },
});

/**
 * Login, logout and the session guard (E3-02).
 * `module` mounts the routes; `requireSession` protects any other route.
 */
export function createAuth({
  accounts,
  sessions,
  limiter = new LoginLimiter(),
  secureCookie = 'auto',
}: AuthOptions): { module: AppModule; requireSession: ReturnType<typeof createRequireSession> } {
  const requireSession = createRequireSession(sessions, secureCookie);

  const module: AppModule = (app) => {
    app.post(
      '/api/auth/login',
      { schema: { body: LoginRequestSchema, response: { 200: AuthStateSchema } } },
      async (request, reply) => {
        const gate = limiter.begin(request.ip);
        if (!gate.allowed) {
          const seconds = Math.ceil(gate.retryAfterMs / 1000);
          request.log.warn({ ip: request.ip }, 'login blocked by the attempt limit');
          reply.header('retry-after', String(seconds));
          throw new AppError(
            'TOO_MANY_REQUESTS',
            `Muitas tentativas. Tente de novo em ${seconds} s.`,
          );
        }

        // Same work and same answer whether the password is wrong or there is no account.
        const ok = await accounts.verifyPassword(request.body.password);
        if (!ok) {
          request.log.warn({ ip: request.ip }, 'login failed');
          throw new AppError('UNAUTHORIZED', 'Senha incorreta.');
        }
        gate.attempt.succeed();

        const { token, session } = sessions.create(
          request.body.deviceLabel ?? DEFAULT_DEVICE_LABEL,
        );
        reply.header(
          'set-cookie',
          sessionCookie(token, {
            secure: isSecure(secureCookie, request),
            maxAgeSeconds: sessions.cookieMaxAgeSeconds,
          }),
        );
        request.log.info({ ip: request.ip }, 'login succeeded');
        return stateOf(session);
      },
    );

    // Idempotent and open to everyone: leaving must always work, even with a dead session.
    app.post('/api/auth/logout', async (request, reply) => {
      sessions.revoke(sessionTokenOf(request));
      reply.header('set-cookie', clearedSessionCookie(isSecure(secureCookie, request)));
      return reply.status(204).send();
    });

    app.get(
      '/api/auth/me',
      { preHandler: requireSession, schema: { response: { 200: AuthStateSchema } } },
      (request) => stateOf(request.session!),
    );

    // Stolen cookie or lost device: ends every login, this one included.
    app.post(
      '/api/auth/logout-all',
      { preHandler: requireSession, schema: { response: { 200: LogoutAllResponseSchema } } },
      (request, reply) => {
        const sessionsClosed = sessions.revokeAll();
        reply.header('set-cookie', clearedSessionCookie(isSecure(secureCookie, request)));
        request.log.info({ sessionsClosed }, 'all sessions closed');
        return { sessionsClosed };
      },
    );
  };

  return { module, requireSession };
}

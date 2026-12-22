import type { FastifyInstance } from 'fastify';
import { assertCsrf } from './csrf.js';

/**
 * Basic protections that apply to every route, installed once by the composition root:
 * CSRF check on state-changing `/api` requests and security headers on every response.
 * HSTS and the Content-Security-Policy belong to Caddy (deploy/Caddyfile), which knows the
 * domain and the built web app.
 */
export function installSecurity(app: FastifyInstance): void {
  app.addHook('onRequest', (request, _reply, done) => {
    try {
      assertCsrf(request);
      done();
    } catch (err) {
      done(err as Error);
    }
  });

  app.addHook('onSend', (request, reply, payload, done) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('cross-origin-opener-policy', 'same-origin');
    reply.header('cross-origin-resource-policy', 'same-origin');
    // API answers may carry account data: never keep them in a cache.
    if (request.url.startsWith('/api/')) reply.header('cache-control', 'no-store');
    done(null, payload);
  });
}

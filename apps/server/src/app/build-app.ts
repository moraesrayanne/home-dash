import { existsSync } from 'node:fs';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { healthModule } from '../modules/health/routes.js';
import { WsHub, wsModule, type WsAuth } from '../platform/ws-hub/index.js';
import { installErrorHandling } from './error-handler.js';
import { installSecurity } from './security.js';
import type { AppModule } from './types.js';

export interface AppOptions {
  version: string;
  /** Directory with the built web app. Served only when it exists (production). */
  webDir?: string;
  /** pino-compatible logger (platform/logger, E1-02). Silent when omitted. */
  logger?: FastifyBaseLogger;
  /** Extra modules to mount besides the built-in ones (health). */
  modules?: AppModule[];
  /** Realtime hub behind `/ws`. Modules publish through it; created empty when omitted. */
  hub?: WsHub;
  /** Gates of `/ws` and `/ws/agent`. Without them every connection is refused. */
  wsAuth?: WsAuth;
  /** True behind the reverse proxy: client IP and protocol come from its forwarded headers. */
  trustProxy?: boolean;
}

/**
 * Composition root: the only place that wires validation, error handling, modules and,
 * later, the real or fake providers (HD_ENV).
 */
export async function buildApp({
  version,
  webDir,
  logger,
  modules = [],
  hub,
  wsAuth,
  trustProxy = false,
}: AppOptions): Promise<FastifyInstance> {
  const app = (
    logger
      ? Fastify({ loggerInstance: logger, trustProxy })
      : Fastify({ logger: false, trustProxy })
  ).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  const serveWeb = webDir !== undefined && existsSync(webDir);
  installErrorHandling(app, { spaFallback: serveWeb });
  installSecurity(app);

  const wsHub = hub ?? new WsHub({ logger: app.log });

  for (const mount of [healthModule({ version }), wsModule(wsHub, wsAuth), ...modules]) {
    await mount(app);
  }

  if (serveWeb) {
    await app.register(fastifyStatic, {
      root: webDir,
      // Vite emits content-hashed files under /assets: safe to cache for a year.
      // Everything else (index.html, icons) must be revalidated so a reload picks up new builds.
      cacheControl: false,
      setHeaders: (res, filePath) => {
        const hashed = /[\\/]assets[\\/]/.test(filePath);
        res.header('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }

  return app;
}

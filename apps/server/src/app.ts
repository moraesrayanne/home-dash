import { existsSync } from 'node:fs';
import fastifyStatic from '@fastify/static';
import { HealthSchema } from '@hd/shared';
import Fastify, { type FastifyInstance } from 'fastify';

export interface AppOptions {
  version: string;
  /** Directory with the built web app. Served only when it exists (production). */
  webDir?: string;
}

export async function buildApp({ version, webDir }: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  app.get('/api/health', () => HealthSchema.parse({ status: 'ok', version }));

  if (webDir !== undefined && existsSync(webDir)) {
    await app.register(fastifyStatic, { root: webDir });
  }

  return app;
}

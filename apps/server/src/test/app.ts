import type { FastifyInstance } from 'fastify';
import { type AppOptions, buildApp } from '../app/index.js';

/**
 * Builds the app for an integration test and closes it afterwards.
 * Use with `inject`: no port is opened.
 */
export async function withTestApp(
  run: (app: FastifyInstance) => Promise<void>,
  options: Partial<AppOptions> = {},
): Promise<void> {
  const app = await buildApp({ version: '0.0.0-test', ...options });
  try {
    await run(app);
  } finally {
    await app.close();
  }
}

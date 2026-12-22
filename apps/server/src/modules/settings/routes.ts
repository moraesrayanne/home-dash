import { SettingsPatchSchema, SettingsSchema } from '@hd/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppModule } from '../../app/types.js';
import type { SettingsService } from './settings-service.js';

type Guard = (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => void;

/**
 * `GET /api/settings` and `PUT /api/settings`, both behind the session guard. The state-changing
 * PUT also needs the CSRF header (app/csrf.ts). The response is always the validated
 * `Settings` shape, so nothing else in the table can leak through it.
 */
export function settingsModule(service: SettingsService, requireSession: Guard): AppModule {
  return (app) => {
    app.get(
      '/api/settings',
      { preHandler: requireSession, schema: { response: { 200: SettingsSchema } } },
      () => service.get(),
    );

    app.put(
      '/api/settings',
      {
        preHandler: requireSession,
        schema: { body: SettingsPatchSchema, response: { 200: SettingsSchema } },
      },
      (request) => service.update(request.body),
    );
  };
}

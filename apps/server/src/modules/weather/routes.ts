import { WEATHER_PATH, WeatherRequestSchema, WeatherResponseSchema } from '@hd/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppModule } from '../../app/types.js';
import type { WeatherService } from './weather-service.js';

type Guard = (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => void;

/**
 * `POST /api/weather`, behind the session guard. A POST although it only reads: the position goes
 * in the body, because an address is logged. A provider that is down is a 200 with its `status`.
 */
export function weatherModule(service: WeatherService, requireSession: Guard): AppModule {
  return (app) => {
    app.post(
      WEATHER_PATH,
      {
        preHandler: requireSession,
        schema: { body: WeatherRequestSchema, response: { 200: WeatherResponseSchema } },
      },
      (request) => service.get(request.body.position),
    );
    app.addHook('onClose', () => service.stop());
  };
}

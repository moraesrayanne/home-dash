import { WEATHER_PATH } from '@hd/shared';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

// Shared MSW server: tests add handlers with `server.use(...)`. The Início always asks for the
// weather; here it gets no answer, unless the test is about it.
export const server = setupServer(http.post(WEATHER_PATH, () => HttpResponse.error()));

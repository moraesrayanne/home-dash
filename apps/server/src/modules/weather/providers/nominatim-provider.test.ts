import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FakePlaceNameProvider } from './fake-place-name-provider.js';
import { NominatimProvider } from './nominatim-provider.js';

const URL_ = 'https://names.example.com/reverse';
// Synthetic position, in the middle of the ocean.
const PLACE = { latitude: 0.1234, longitude: -20.5678 };

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const provider = new NominatimProvider({ url: URL_ });
/** Synthetic answers, with the fields of the real ones. */
const answer = (body: object | string, status = 200) => {
  const seen: Request[] = [];
  server.use(
    http.get(URL_, ({ request }) => {
      seen.push(request);
      return typeof body === 'string'
        ? new HttpResponse(body, { status })
        : HttpResponse.json(body, { status });
    }),
  );
  return seen;
};
const address = (fields: object) =>
  answer({ name: 'x', address: { country_code: 'br', ...fields } });

describe('NominatimProvider', () => {
  it('asks only for the municipality of the rounded position, and does not say who asks', async () => {
    const seen = address({ municipality: 'Cidade Inventada' });
    expect(await provider.getPlaceName(PLACE)).toBe('Cidade Inventada');
    expect(Object.fromEntries(new URL(seen[0]!.url).searchParams)).toEqual({
      format: 'jsonv2',
      lat: '0.12',
      lon: '-20.57',
      zoom: '10',
      layer: 'address',
      'accept-language': 'pt-BR',
    });
    expect(seen[0]!.headers.get('user-agent')).toBe('wall-panel/1.0');
  });

  it.each([
    ['city', { city: 'Lugar' }],
    ['town', { town: 'Lugar' }],
    ['village', { village: 'Lugar' }],
    ['municipality before a village in it', { village: 'Vila', municipality: 'Lugar' }],
    ['city before a village in it', { suburb: 'Bairro', village: 'Vila', city: 'Lugar' }],
  ])('uses the %s', async (_name, fields) => {
    address(fields);
    expect(await provider.getPlaceName(PLACE)).toBe('Lugar');
  });

  it('calls any region of the Federal District Brasília', async () => {
    address({ city: 'Região Inventada', 'ISO3166-2-lvl4': 'BR-DF' });
    expect(await provider.getPlaceName(PLACE)).toBe('Brasília');
  });

  it('has no name at sea, nor where there is only a state', async () => {
    answer({ error: 'Unable to geocode' });
    expect(await provider.getPlaceName(PLACE)).toBeNull();
    address({ state: 'Estado' });
    expect(await provider.getPlaceName(PLACE)).toBeNull();
  });

  it.each<[string, object | string, number]>([
    ['the limit was passed', 'slow down 0.12', 429],
    ['it is blocked', 'blocked 0.12', 403],
    ['the server is down', { error: 'near 0.12' }, 503],
    ['it is not JSON', '<html>0.12</html>', 200],
    ['another error comes as a success', { error: 'near 0.12' }, 200],
    ['the name is not a text', { address: { city: 12 } }, 200],
    ['the name is absurdly long', { address: { city: '0.12'.repeat(50) } }, 200],
  ])('fails when %s, without quoting it', async (_name, body, status) => {
    answer(body, status);
    const error: unknown = await provider.getPlaceName(PLACE).catch((err: unknown) => err);
    expect(error).toMatchObject({ name: 'NominatimError' });
    expect(String(error)).not.toMatch(/0\.12|names\.example/);
  });

  it('does not follow a redirect', async () => {
    server.use(http.get(URL_, () => HttpResponse.redirect('https://other.example.com/')));
    await expect(provider.getPlaceName(PLACE)).rejects.toThrow();
  });
});

it('the fake one always has a name', async () => {
  expect(await new FakePlaceNameProvider().getPlaceName()).toBe('Belo Horizonte');
});

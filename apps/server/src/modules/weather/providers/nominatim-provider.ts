import { PlaceNameSchema, roundPosition, type Position } from '@hd/shared';
import { z } from 'zod';
import type { PlaceNameProvider } from '../ports.js';

/** The policy asks for one that is not the default of the library. Nothing about who runs it. */
const USER_AGENT = 'wall-panel/1.0';

const name = PlaceNameSchema.optional();

/** Only what is used. A point with nothing around it is a 200 with `error`. */
const ResponseSchema = z.union([
  z.object({ error: z.literal('Unable to geocode') }),
  z.object({
    address: z.object({
      municipality: name,
      city: name,
      town: name,
      village: name,
      'ISO3166-2-lvl4': z.string().optional(),
    }),
  }),
]);

/** The message never carries the URL, the coordinates or the response. */
export class NominatimError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NominatimError';
  }
}

export interface NominatimOptions {
  /** The `/reverse` address of the public server or of another one with the same API. */
  url: string;
  fetch?: typeof globalThis.fetch;
}

/**
 * Name of the municipality from OpenStreetMap data, which must be credited where it is shown.
 * The public server allows one request per second and wants results cached: `PlaceNames` does
 * both (https://operations.osmfoundation.org/policies/nominatim/).
 */
export class NominatimProvider implements PlaceNameProvider {
  constructor(private readonly options: NominatimOptions) {}

  async getPlaceName(position: Position, signal?: AbortSignal): Promise<string | null> {
    const { url, fetch = globalThis.fetch } = this.options;
    const response = await fetch(buildUrl(url, position), {
      headers: { 'User-Agent': USER_AGENT },
      // A redirect would hand the location to another host.
      redirect: 'error',
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new NominatimError(`Nominatim answered ${response.status}`);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (err) {
      signal?.throwIfAborted();
      // The parser message quotes the text it failed on: it is not passed along.
      if (err instanceof SyntaxError) throw new NominatimError('response is not JSON');
      throw err;
    }
    const parsed = ResponseSchema.safeParse(body);
    if (!parsed.success) throw new NominatimError('response does not match the schema');
    if ('error' in parsed.data) return null;

    const { address } = parsed.data;
    // The Federal District has no municipalities: the answer is a region of Brasília.
    if (address['ISO3166-2-lvl4'] === 'BR-DF') return 'Brasília';
    // Brazil comes as `municipality`; other countries vary with how the place is tagged.
    return address.municipality ?? address.city ?? address.town ?? address.village ?? null;
  }
}

function buildUrl(base: string, position: Position): string {
  const { latitude, longitude } = roundPosition(position);
  const url = new URL(base);
  url.search = new URLSearchParams({
    format: 'jsonv2',
    lat: latitude.toFixed(2),
    lon: longitude.toFixed(2),
    // The level of the municipality: no district, street or building.
    zoom: '10',
    layer: 'address',
    'accept-language': 'pt-BR',
  }).toString();
  return url.href;
}

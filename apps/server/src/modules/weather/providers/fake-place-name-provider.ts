import type { PlaceNameProvider } from '../ports.js';

/** The city of the design, wherever the device is. */
export class FakePlaceNameProvider implements PlaceNameProvider {
  getPlaceName(): Promise<string> {
    return Promise.resolve('Belo Horizonte');
  }
}

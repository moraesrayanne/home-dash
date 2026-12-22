import { describe, expect, it } from 'vitest';
import { describeWeatherProviderContract } from '../../../test/provider-contracts.js';
import { FakeWeatherProvider } from './fake-weather-provider.js';

const NOW = new Date('2026-12-22T15:30:00Z');
const make = () => new FakeWeatherProvider({ now: () => NOW });

describeWeatherProviderContract('fake', make, NOW);

describe('FakeWeatherProvider', () => {
  it('is deterministic and starts at the current hour', async () => {
    const weather = await make().getWeather();
    expect(weather).toEqual(await make().getWeather());
    expect(weather.hourly[0]!.time).toBe('2026-12-22T15:00:00.000Z');
    expect(weather.updatedAt).toBe(NOW.toISOString());
  });
});

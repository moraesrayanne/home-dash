import { describe, expect, it } from 'vitest';
import { describeDeviceProviderContract } from '../../../test/provider-contracts.js';
import { FakeDeviceProvider } from './fake-device-provider.js';

describeDeviceProviderContract('fake', () => new FakeDeviceProvider());

describe('FakeDeviceProvider', () => {
  it('applies brightness, color and temperature to devices that support them', async () => {
    const provider = new FakeDeviceProvider();
    expect(
      (await provider.sendCommand('fake-light-living', { command: 'brightness', value: 30 })).state
        .brightness,
    ).toBe(30);
    expect(
      (await provider.sendCommand('fake-light-living', { command: 'color', value: '#00ff00' }))
        .state.color,
    ).toBe('#00ff00');
    expect(
      (await provider.sendCommand('fake-ac-bedroom', { command: 'temperature', value: 22 })).state
        .temperature,
    ).toBe(22);
  });

  it('refuses a color on a plug with a clear message and leaves it unchanged', async () => {
    const provider = new FakeDeviceProvider();
    const before = await provider.listDevices();
    await expect(
      provider.sendCommand('fake-plug-office', { command: 'color', value: '#00ff00' }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Tomada do escritório não aceita mudança de cor.',
    });
    expect(await provider.listDevices()).toEqual(before);
  });
});

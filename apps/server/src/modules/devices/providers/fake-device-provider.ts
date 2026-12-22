import type { Device, DeviceCapability, DeviceCommand } from '@hd/shared';
import { AppError } from '../../../app/errors.js';
import type { DeviceProvider } from '../ports.js';

const PROVIDER = 'fake';

const seed = (): Device[] => [
  {
    id: 'fake-light-living',
    provider: PROVIDER,
    name: 'Luz da sala',
    room: 'Sala',
    type: 'light',
    capabilities: ['power', 'brightness', 'color'],
    online: true,
    state: { on: true, brightness: 80, color: '#ffd9a0' },
  },
  {
    id: 'fake-plug-office',
    provider: PROVIDER,
    name: 'Tomada do escritório',
    room: 'Escritório',
    type: 'plug',
    capabilities: ['power'],
    online: true,
    state: { on: false },
  },
  {
    id: 'fake-ac-bedroom',
    provider: PROVIDER,
    name: 'Ar-condicionado',
    room: 'Quarto',
    type: 'ac',
    capabilities: ['power', 'temperature'],
    online: true,
    state: { on: false, temperature: 24 },
  },
];

const NEEDS: Record<DeviceCommand['command'], DeviceCapability> = {
  power: 'power',
  brightness: 'brightness',
  color: 'color',
  temperature: 'temperature',
};

/** In-memory devices. Commands change the state like a real device would. */
export class FakeDeviceProvider implements DeviceProvider {
  private devices = seed();

  listDevices(): Promise<Device[]> {
    return Promise.resolve(structuredClone(this.devices));
  }

  sendCommand(deviceId: string, command: DeviceCommand): Promise<Device> {
    const device = this.devices.find((d) => d.id === deviceId);
    if (!device) return Promise.reject(new AppError('NOT_FOUND'));
    if (!device.capabilities.includes(NEEDS[command.command])) {
      return Promise.reject(new AppError('BAD_REQUEST'));
    }
    switch (command.command) {
      case 'power':
        device.state.on = command.value;
        break;
      case 'brightness':
        device.state.brightness = command.value;
        break;
      case 'color':
        device.state.color = command.value;
        break;
      case 'temperature':
        device.state.temperature = command.value;
        break;
    }
    return Promise.resolve(structuredClone(device));
  }
}

import type { Device, DeviceCommand } from '@hd/shared';

/** Where smart-home devices come from (Tuya cloud, ConnectLife, a fake...). */
export interface DeviceProvider {
  /** Every device the provider knows, with its current state. */
  listDevices(): Promise<Device[]>;
  /**
   * Applies a command and returns the device with its new state.
   * Throws `AppError('NOT_FOUND')` for an unknown id and `AppError('BAD_REQUEST')`
   * when the device lacks the capability the command needs (use `assertDeviceAccepts`).
   */
  sendCommand(deviceId: string, command: DeviceCommand): Promise<Device>;
}

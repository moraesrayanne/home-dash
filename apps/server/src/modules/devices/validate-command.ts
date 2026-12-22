import { deviceCommandProblem, type Device, type DeviceCommand } from '@hd/shared';
import { AppError } from '../../app/errors.js';

/**
 * Throws `AppError('BAD_REQUEST')` with a clear pt-BR message when the device lacks the
 * capability the command needs. Every provider calls it before touching the device.
 */
export function assertDeviceAccepts(device: Device, command: DeviceCommand): void {
  const problem = deviceCommandProblem(device, command);
  if (problem !== undefined) throw new AppError('BAD_REQUEST', problem);
}

import { z } from 'zod';

export const DEVICE_TYPES = ['light', 'plug', 'ac'] as const;
export const DeviceTypeSchema = z.enum(DEVICE_TYPES);
export type DeviceType = z.infer<typeof DeviceTypeSchema>;

/** What a device accepts; the UI shows only the controls it lists. */
export const DEVICE_CAPABILITIES = ['power', 'brightness', 'color', 'temperature'] as const;
export const DeviceCapabilitySchema = z.enum(DEVICE_CAPABILITIES);
export type DeviceCapability = z.infer<typeof DeviceCapabilitySchema>;

/** Current state. Fields appear only if the device has the matching capability. */
export const DeviceStateSchema = z.object({
  on: z.boolean(),
  /** 0 to 100. */
  brightness: z.number().int().min(0).max(100).optional(),
  /** Hex color, `#rrggbb`. */
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/)
    .optional(),
  /** Target temperature in Celsius (air conditioner). */
  temperature: z.number().min(16).max(30).optional(),
});
export type DeviceState = z.infer<typeof DeviceStateSchema>;

export const DeviceSchema = z.object({
  id: z.string().min(1),
  /** Which integration owns it (`tuya`, `connectlife`, `fake`...). */
  provider: z.string().min(1),
  name: z.string().min(1),
  room: z.string().min(1),
  type: DeviceTypeSchema,
  capabilities: z.array(DeviceCapabilitySchema),
  online: z.boolean(),
  state: DeviceStateSchema,
});
export type Device = z.infer<typeof DeviceSchema>;

/** A change to a device. Same vocabulary for every provider. */
export const DeviceCommandSchema = z.discriminatedUnion('command', [
  z.object({ command: z.literal('power'), value: z.boolean() }),
  z.object({ command: z.literal('brightness'), value: z.number().int().min(0).max(100) }),
  z.object({ command: z.literal('color'), value: DeviceStateSchema.shape.color.unwrap() }),
  z.object({ command: z.literal('temperature'), value: z.number().min(16).max(30) }),
]);
export type DeviceCommand = z.infer<typeof DeviceCommandSchema>;

/**
 * One command aimed at one device: the payload of `device.command` and each step of a scene.
 * Flat on purpose: `{ deviceId, command, value }`.
 */
export const DeviceActionSchema = z
  .object({ deviceId: z.string().min(1) })
  .and(DeviceCommandSchema);
export type DeviceAction = z.infer<typeof DeviceActionSchema>;

/** What each command does, in pt-BR, to complete "<device> não aceita ...". */
const COMMAND_LABELS: Record<DeviceCommand['command'], string> = {
  power: 'ligar e desligar',
  brightness: 'ajuste de brilho',
  color: 'mudança de cor',
  temperature: 'ajuste de temperatura',
};

/**
 * Checks a command against what the device accepts. Returns the reason for the refusal, in
 * pt-BR and ready to show, or undefined when the command is fine. Works for any provider:
 * each command needs the capability of the same name.
 */
export function deviceCommandProblem(
  device: Pick<Device, 'name' | 'capabilities'>,
  { command }: DeviceCommand,
): string | undefined {
  if (device.capabilities.includes(command)) return undefined;
  return `${device.name} não aceita ${COMMAND_LABELS[command]}.`;
}

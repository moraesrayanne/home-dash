import { describe, expect, it } from 'vitest';
import {
  DEVICE_CAPABILITIES,
  DeviceActionSchema,
  SceneSchema,
  deviceCommandProblem,
  type DeviceCommand,
} from './index.js';

const COMMANDS: DeviceCommand[] = [
  { command: 'power', value: true },
  { command: 'brightness', value: 50 },
  { command: 'color', value: '#112233' },
  { command: 'temperature', value: 22 },
];

describe('deviceCommandProblem', () => {
  it('accepts exactly the commands whose capability the device has', () => {
    for (const capability of DEVICE_CAPABILITIES) {
      const device = { name: 'X', capabilities: [capability] };
      const accepted = COMMANDS.filter((c) => deviceCommandProblem(device, c) === undefined);
      expect(accepted.map((c) => c.command)).toEqual([capability]);
    }
  });

  it('explains in pt-BR why a plug refuses each command', () => {
    const plug = { name: 'Tomada do escritório', capabilities: ['power' as const] };
    expect(COMMANDS.map((c) => deviceCommandProblem(plug, c))).toEqual([
      undefined,
      'Tomada do escritório não aceita ajuste de brilho.',
      'Tomada do escritório não aceita mudança de cor.',
      'Tomada do escritório não aceita ajuste de temperatura.',
    ]);
  });

  it('refuses everything on a device without capabilities', () => {
    const device = { name: 'X', capabilities: [] };
    expect(COMMANDS.every((c) => deviceCommandProblem(device, c) !== undefined)).toBe(true);
  });
});

describe('device actions and scenes', () => {
  it('needs a device, a known command and a value of the right type', () => {
    const ok = { deviceId: 'd1', command: 'brightness', value: 40 };
    expect(DeviceActionSchema.parse(ok)).toEqual(ok);
    for (const bad of [
      { command: 'power', value: true },
      { deviceId: '', command: 'power', value: true },
      { deviceId: 'd1', command: 'on' },
      { deviceId: 'd1', command: 'power', value: 'yes' },
      { deviceId: 'd1', command: 'brightness', value: 101 },
    ]) {
      expect(DeviceActionSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('accepts a scene with several devices or none, and refuses a broken action', () => {
    const scene = {
      id: 'relax',
      name: 'Relaxar',
      actions: [
        { deviceId: 'd1', command: 'color', value: '#ffd9a0' },
        { deviceId: 'd2', command: 'power', value: false },
      ],
    };
    expect(SceneSchema.parse(scene)).toEqual(scene);
    expect(SceneSchema.safeParse({ ...scene, actions: [] }).success).toBe(true);
    expect(SceneSchema.safeParse({ ...scene, name: ' ' }).success).toBe(false);
    expect(SceneSchema.safeParse({ ...scene, actions: [{ deviceId: 'd1' }] }).success).toBe(false);
  });
});

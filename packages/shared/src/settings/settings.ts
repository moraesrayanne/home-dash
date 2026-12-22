import { z } from 'zod';

/**
 * Panel settings (E1-09): what can be changed without a redeploy. Stored one key per value in
 * the `settings` table (`weather.city`, `pc.cpuTempLimitC`, ...) and exchanged as nested JSON.
 * Secrets never live here: the account password hash shares the table but is not a setting.
 */

const seconds = (min: number, max: number) => z.number().int().min(min).max(max);

export const WeatherSettingsSchema = z.object({
  /** Name shown on the weather card; null until a location is saved. */
  city: z.string().trim().min(1).max(80).nullable(),
  /** Null until a location is saved: without one there is no weather, never another city's. */
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});

export const PcSettingsSchema = z.object({
  /** Critical CPU temperature in degrees Celsius. */
  cpuTempLimitC: z.number().min(40).max(120),
  /** Critical GPU temperature in degrees Celsius. */
  gpuTempLimitC: z.number().min(40).max(120),
  /** Sound with the red alert screen. Off by default: the alarm is optional (RF-73). */
  alarmSound: z.boolean(),
});

export const IdleSettingsSchema = z.object({
  /** Seconds without touch before the idle mode (photos and clock) starts. */
  timeoutSeconds: seconds(30, 3600),
});

/** Polling intervals in seconds (defaults follow docs/architecture.md, "Integracoes"). */
export const IntervalSettingsSchema = z.object({
  calendarSeconds: seconds(30, 3600),
  tasksSeconds: seconds(30, 3600),
  weatherSeconds: seconds(60, 7200),
  /** Only while the Home screen is visible. */
  playerSeconds: seconds(1, 60),
  /** Only while the House screen is open. */
  deviceSeconds: seconds(2, 300),
});

export const SettingsSchema = z.object({
  weather: WeatherSettingsSchema,
  pc: PcSettingsSchema,
  idle: IdleSettingsSchema,
  intervals: IntervalSettingsSchema,
});
export type Settings = z.infer<typeof SettingsSchema>;

/**
 * Values used until something is saved. The schemas above have no `.default()` on purpose:
 * a default inside a partial patch would silently reset the keys the caller did not send.
 */
export const DEFAULT_SETTINGS: Settings = {
  weather: { city: null, latitude: null, longitude: null },
  pc: { cpuTempLimitC: 90, gpuTempLimitC: 83, alarmSound: false },
  idle: { timeoutSeconds: 300 },
  intervals: {
    calendarSeconds: 300,
    tasksSeconds: 120,
    weatherSeconds: 900,
    playerSeconds: 3,
    deviceSeconds: 10,
  },
};

/** Body of `PUT /api/settings`: any subset of the settings; unknown keys are refused. */
export const SettingsPatchSchema = z
  .object({
    weather: WeatherSettingsSchema.partial()
      .strict()
      .refine(
        (w) =>
          (w.latitude === undefined) === (w.longitude === undefined) &&
          (w.latitude === null) === (w.longitude === null),
        { message: 'Informe latitude e longitude juntas.', path: ['latitude'] },
      )
      .optional(),
    pc: PcSettingsSchema.partial().strict().optional(),
    idle: IdleSettingsSchema.partial().strict().optional(),
    intervals: IntervalSettingsSchema.partial().strict().optional(),
  })
  .strict();
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;

import { z } from 'zod';

/**
 * Panel settings (E1-09): what can be changed without a redeploy. Stored one key per value in
 * the `settings` table (`pc.cpuTempLimitC`, ...) and exchanged as nested JSON.
 * A row whose key is no longer declared here, such as the location saved by older versions, is ignored.
 * Secrets never live here: the account password hash shares the table but is not a setting.
 */

const seconds = (min: number, max: number) => z.number().int().min(min).max(max);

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

export const TaskSettingsSchema = z.object({
  /** Google Tasks list on the panel. Null, or a list that is gone: the first of the account. */
  listId: z.string().min(1).max(200).nullable(),
});

/** Colors of the panel. Their values are in the theme of the web app. */
export const ThemeSchema = z.enum(['azul', 'floresta', 'noite']);
export type Theme = z.infer<typeof ThemeSchema>;

export const AppearanceSettingsSchema = z.object({
  theme: ThemeSchema,
  /** Uses "noite" from 22:00 to 06:30, whatever the chosen theme. Off: nothing changes by itself. */
  autoNight: z.boolean(),
});
export type AppearanceSettings = z.infer<typeof AppearanceSettingsSchema>;

export const SettingsSchema = z.object({
  pc: PcSettingsSchema,
  idle: IdleSettingsSchema,
  intervals: IntervalSettingsSchema,
  tasks: TaskSettingsSchema,
  appearance: AppearanceSettingsSchema,
});
export type Settings = z.infer<typeof SettingsSchema>;

/**
 * Values used until something is saved. The schemas above have no `.default()` on purpose:
 * a default inside a partial patch would silently reset the keys the caller did not send.
 */
export const DEFAULT_SETTINGS: Settings = {
  pc: { cpuTempLimitC: 90, gpuTempLimitC: 83, alarmSound: false },
  idle: { timeoutSeconds: 300 },
  intervals: {
    calendarSeconds: 300,
    tasksSeconds: 120,
    weatherSeconds: 900,
    playerSeconds: 3,
    deviceSeconds: 10,
  },
  tasks: { listId: null },
  appearance: { theme: 'azul', autoNight: false },
};

/** Body of `PUT /api/settings`: any subset of the settings; unknown keys are refused. */
export const SettingsPatchSchema = z
  .object({
    pc: PcSettingsSchema.partial().strict().optional(),
    idle: IdleSettingsSchema.partial().strict().optional(),
    intervals: IntervalSettingsSchema.partial().strict().optional(),
    tasks: TaskSettingsSchema.partial().strict().optional(),
    appearance: AppearanceSettingsSchema.partial().strict().optional(),
  })
  .strict();
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;

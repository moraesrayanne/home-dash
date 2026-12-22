import { DEFAULT_SETTINGS, SettingsSchema, type Settings, type SettingsPatch } from '@hd/shared';
import { inArray } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../../platform/db/index.js';
import { schema } from '../../platform/db/index.js';

const { settings: settingsTable } = schema;

type Group = keyof Settings;

/** Every key the module owns, as `group.name`. Anything else in the table is not a setting. */
const GROUPS = Object.keys(SettingsSchema.shape) as Group[];

const keyOf = (group: string, name: string) => `${group}.${name}`;

const fieldsOf = (group: Group): Record<string, z.ZodType> =>
  (SettingsSchema.shape[group] as z.ZodObject).shape;

const ALL_KEYS: string[] = GROUPS.flatMap((g) => Object.keys(fieldsOf(g)).map((n) => keyOf(g, n)));

export interface SettingsServiceOptions {
  /** Called after a successful change with the new settings (E1-09 broadcasts them) and the old ones. */
  onChange?: (settings: Settings, previous: Settings) => void;
}

/**
 * Reads and writes the `settings` table with one Zod schema per key. Reads go to the database
 * every time, so a saved value is used by the next read: nothing is cached here.
 * Only the keys declared in `SettingsSchema` are ever read or written, which keeps
 * `auth.password_hash` and any future secret out of reach.
 */
export class SettingsService {
  constructor(
    private readonly db: Db,
    private readonly options: SettingsServiceOptions = {},
  ) {}

  /** Current settings. A missing or corrupted value falls back to its default. */
  get(): Settings {
    const rows = this.db
      .select()
      .from(settingsTable)
      .where(inArray(settingsTable.key, ALL_KEYS))
      .all();
    const stored = new Map(rows.map((r) => [r.key, r.value]));

    const result: Record<string, Record<string, unknown>> = {};
    for (const group of GROUPS) {
      result[group] = { ...DEFAULT_SETTINGS[group] };
      for (const name of Object.keys(fieldsOf(group))) {
        const text = stored.get(keyOf(group, name));
        if (text === undefined) continue;
        try {
          const value: unknown = JSON.parse(text);
          // Keep only a value its own schema accepts; otherwise the default applies.
          if (fieldsOf(group)[name]!.safeParse(value).success) result[group][name] = value;
        } catch {
          // corrupted text: ignored, the default applies
        }
      }
    }
    return SettingsSchema.parse(result);
  }

  /** Saves the given values (already validated by `SettingsPatchSchema`) and returns all settings. */
  update(patch: SettingsPatch): Settings {
    const previous = this.get();
    this.db.transaction((tx) => {
      for (const group of GROUPS) {
        const values = patch[group] as Record<string, unknown> | undefined;
        if (!values) continue;
        for (const [name, value] of Object.entries(values)) {
          if (value === undefined || !(name in fieldsOf(group))) continue;
          const row = { key: keyOf(group, name), value: JSON.stringify(value) };
          tx.insert(settingsTable)
            .values(row)
            .onConflictDoUpdate({ target: settingsTable.key, set: { value: row.value } })
            .run();
        }
      }
    });
    const current = this.get();
    this.options.onChange?.(current, previous);
    return current;
  }

  /** Removes the stored values, returning every setting to its default. Used by tests and tools. */
  reset(): void {
    this.db.delete(settingsTable).where(inArray(settingsTable.key, ALL_KEYS)).run();
  }
}

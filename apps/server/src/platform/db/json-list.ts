import { customType } from 'drizzle-orm/sqlite-core';
import type { z } from 'zod';

/**
 * Text column that holds a JSON list. Reading never throws: anything that is not a list reads
 * as empty, and an item its schema refuses (a newer or hand-edited value) is left out.
 */
export const jsonList = <S extends z.ZodType>(name: string, item: S) =>
  customType<{ data: z.infer<S>[]; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => JSON.stringify(value),
    fromDriver: (raw) => {
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        return [];
      }
      if (!Array.isArray(json)) return [];
      return json.flatMap((entry) => {
        const parsed = item.safeParse(entry);
        return parsed.success ? [parsed.data] : [];
      });
    },
  })(name);

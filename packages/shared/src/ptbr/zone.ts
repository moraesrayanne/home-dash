/** Fixed locale and time zone: the panel never depends on the device settings. */
export const LOCALE = 'pt-BR';
export const TIME_ZONE = 'America/Sao_Paulo';

export type DateInput = Date | number;

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
}

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

export function toDate(input: DateInput): Date {
  const date = typeof input === 'number' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date');
  }
  return date;
}

/** Calendar fields of an instant as seen in America/Sao_Paulo. */
export function getZonedParts(input: DateInput): ZonedParts {
  const values: Record<string, number> = {};
  for (const part of partsFormatter.formatToParts(toDate(input))) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }
  return {
    year: values['year'] ?? 0,
    month: values['month'] ?? 0,
    day: values['day'] ?? 0,
    hour: values['hour'] ?? 0,
    minute: values['minute'] ?? 0,
    second: values['second'] ?? 0,
  };
}

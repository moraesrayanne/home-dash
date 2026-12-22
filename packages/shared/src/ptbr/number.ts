import { LOCALE } from './zone.js';

const NBSP = '\u00a0';

export interface FormatNumberOptions {
  /** Fixed number of decimal places (default 0). */
  decimals?: number;
  /** Unit text, e.g. "°C", "%", "km/h". */
  unit?: string;
}

/**
 * Number in pt-BR: comma as decimal separator, dot for thousands.
 * "21,5 °C", "50%", "1.234,5 kW". The unit is separated by a non-breaking
 * space, except "%" which is attached.
 */
export function formatNumber(value: number, options: FormatNumberOptions = {}): string {
  if (!Number.isFinite(value)) {
    throw new RangeError('Value must be a finite number');
  }
  const decimals = options.decimals ?? 0;
  // Avoid "-0" and "-0,0" after rounding.
  const rounded = Number(value.toFixed(decimals));
  const text = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: true,
  }).format(Object.is(rounded, -0) ? 0 : rounded);
  const { unit } = options;
  if (!unit) {
    return text;
  }
  return unit === '%' ? `${text}%` : `${text}${NBSP}${unit}`;
}

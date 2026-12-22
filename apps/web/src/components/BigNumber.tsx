import { cx } from './cx.js';

type BigNumberProps = {
  // null while there is no reading: the dash is shown and the unit stays.
  value: number | string | null;
  // Always visible (RF: numeral with its unit). "°C", "%", "GB".
  unit: string;
  // "display" is 64/300 (temperature); "compact" is 22/600 (a metric inside a small card).
  size?: 'display' | 'compact';
  className?: string;
};

// Large numeral with its unit always beside it, tabular so values do not jump when they change.
export function BigNumber({ value, unit, size = 'display', className }: BigNumberProps) {
  const display = size === 'display';
  return (
    <p className={cx('m-0 flex items-baseline gap-2', className)}>
      <span
        className={cx(
          'text-text-primary tabular-nums',
          display ? 'text-display-temp' : 'text-title-card',
        )}
      >
        {value ?? '—'}
        {value === null ? <span className="sr-only">sem leitura</span> : null}
      </span>
      <span
        className={cx(
          'text-text-secondary',
          display ? 'text-title-card self-start pt-6' : 'text-caption',
        )}
      >
        {unit}
      </span>
    </p>
  );
}

import type { CSSProperties, InputHTMLAttributes } from 'react';
import { cx } from './cx.js';
import './slider.css';

type SliderProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange' | 'aria-label'
> & {
  value: number;
  onValueChange: (value: number) => void;
  // Name of what it adjusts ("Brilho da luminária"). Required.
  label: string;
  // Spoken value when the number alone says little ("60 por cento").
  valueText?: string;
  min?: number;
  max?: number;
  step?: number;
};

// Slider (DS_06). The value is shown by the caller as text next to it (caption-strong), so the
// level is never only a position or a color.
export function Slider({
  value,
  onValueChange,
  label,
  valueText,
  min = 0,
  max = 100,
  step = 1,
  className,
  style,
  ...rest
}: SliderProps) {
  const span = max - min;
  const fill = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onValueChange(Number(event.currentTarget.value))}
      className={cx('hd-slider', className)}
      style={{ ...style, '--hd-fill': `${fill}%` } as CSSProperties}
      {...rest}
    />
  );
}

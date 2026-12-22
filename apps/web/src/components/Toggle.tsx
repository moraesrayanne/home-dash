import type { ButtonHTMLAttributes } from 'react';
import { CONTROL_STATES, FOCUS_RING, TOUCH_TARGET, cx } from './cx.js';
import { Spinner } from './Spinner.js';

type ToggleProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'role' | 'onChange' | 'aria-checked' | 'aria-label'
> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  // Name of what it switches ("Luz da sala"). Required: the toggle draws no text.
  label: string;
  // "lg" 56x32 (one device), "sm" 46x26 (in a list).
  size?: 'lg' | 'sm';
  // Command sent and not confirmed yet: the knob becomes a spinner and clicks are ignored.
  pending?: boolean;
};

// Switch (DS_06). Real button with role="switch", so Space and Enter work. The state is also
// told by the knob position, not only by the track color.
export function Toggle({
  checked,
  onCheckedChange,
  label,
  size = 'lg',
  pending = false,
  disabled,
  className,
  onClick,
  ...rest
}: ToggleProps) {
  const large = size === 'lg';
  const knob = large ? 24 : 20;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={pending || undefined}
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event);
        if (!pending) onCheckedChange(!checked);
      }}
      className={cx(
        'relative shrink-0 border-0 p-0 transition-colors',
        large ? 'rounded-toggle-lg h-32 w-56' : 'rounded-toggle-sm h-26 w-46',
        TOUCH_TARGET,
        FOCUS_RING,
        CONTROL_STATES,
        pending && 'cursor-progress opacity-50',
        checked ? 'bg-accent' : 'bg-white-a20',
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cx(
          'rounded-circle absolute flex items-center justify-center transition-transform',
          large ? 'top-4 left-4' : 'top-3 left-3',
          pending ? 'bg-transparent' : 'bg-text-on-accent',
          checked && (large ? 'translate-x-24' : 'translate-x-20'),
        )}
        style={{ width: knob, height: knob }}
      >
        {pending ? <Spinner size={knob} /> : null}
      </span>
    </button>
  );
}

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { CONTROL_STATES, FOCUS_RING, TOUCH_TARGET, cx } from './cx.js';
import { Icon, type IconName } from './Icon.js';
import { Spinner } from './Spinner.js';

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  variant?: 'secondary' | 'primary';
  // Icon before the text ("icon plus text" in every state).
  icon?: IconName;
  // Sending: shows the spinner in place of the icon and blocks new clicks.
  loading?: boolean;
  children: ReactNode;
};

// Pill button (.pill2, DS_06): 36 px tall, radius 18, 13/600. The clickable area is 56 px.
export function PillButton({
  variant = 'secondary',
  icon,
  loading = false,
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'text-button inline-flex h-36 items-center gap-8 rounded-button border px-16 whitespace-nowrap transition-colors',
        TOUCH_TARGET,
        FOCUS_RING,
        CONTROL_STATES,
        variant === 'primary'
          ? 'bg-accent-fill-primary text-text-primary border-transparent shadow-ring-inset hover:bg-accent-blue/55'
          : 'bg-white-a06 border-white-a16 text-text-primary hover:bg-white-a12',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </button>
  );
}

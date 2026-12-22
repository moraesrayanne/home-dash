import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { CONTROL_STATES, FOCUS_RING, TOUCH_TARGET, cx } from './cx.js';

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  // Name of the action, read by assistive technology. Required: an icon has no text.
  label: string;
  // The icon: <Icon name="plus" />.
  children: ReactNode;
  // "plain" is transparent (44 px); "tile" is the "+" of the tasks with a faint fill and border.
  variant?: 'plain' | 'tile';
  // 44 px by default; 36 px for the compact ones (tasks, favorite star).
  size?: 'default' | 'small';
  // Toggle button (favorite): aria-pressed. With tone "star" the icon turns gold when pressed.
  pressed?: boolean;
  tone?: 'default' | 'star';
};

// Round icon button (.ib, DS_06). The clickable area is 56 px whatever the drawn size.
export function IconButton({
  label,
  children,
  variant = 'plain',
  size = 'default',
  pressed,
  tone = 'default',
  type = 'button',
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cx(
        'rounded-circle flex shrink-0 items-center justify-center p-0 transition-colors',
        size === 'small' ? 'size-36' : 'size-44',
        TOUCH_TARGET,
        FOCUS_RING,
        CONTROL_STATES,
        variant === 'tile'
          ? 'bg-white-a08 border-white-a14 border hover:bg-white-a16'
          : 'hover:bg-white-a08 border-0 bg-transparent',
        tone === 'star' && !pressed ? 'text-text-secondary' : null,
        tone === 'star' && pressed ? 'text-star' : null,
        tone === 'default' && 'text-text-primary',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

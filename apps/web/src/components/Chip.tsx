import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx.js';
import { Icon, type IconName } from './Icon.js';

type Tone = 'neutral' | 'danger' | 'warn' | 'success';

const TONES: Record<Tone, { box: string; dot: string }> = {
  neutral: { box: 'bg-ink-a55 text-text-chip', dot: 'bg-accent' },
  danger: { box: 'bg-danger-fill-18 text-danger-text', dot: 'bg-danger' },
  warn: { box: 'bg-warn-fill text-warn', dot: 'bg-warn-icon' },
  success: { box: 'bg-success-fill-16 text-success-text', dot: 'bg-success' },
};

type ChipProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  tone?: Tone;
  // Icon before the text; without it a 6 px dot is drawn. The text always tells the state:
  // color is never the only signal.
  icon?: IconName;
  children: ReactNode;
};

// Status chip (DS_06): 12/500, padding 5 12, pill.
export function Chip({ tone = 'neutral', icon, className, children, ...rest }: ChipProps) {
  const style = TONES[tone];
  return (
    <span
      className={cx(
        'text-chip inline-flex h-26 items-center gap-8 rounded-pill px-12 whitespace-nowrap',
        style.box,
        className,
      )}
      {...rest}
    >
      {icon ? (
        <Icon name={icon} size={14} />
      ) : (
        <span aria-hidden="true" className={cx('size-6 rounded-circle', style.dot)} />
      )}
      {children}
    </span>
  );
}

import type { ReactNode } from 'react';
import { cx } from './cx.js';
import { Icon, type IconName } from './Icon.js';

type Tone = 'danger' | 'warn';

const TONES: Record<Tone, { box: string; icon: string; text: string; name: IconName }> = {
  danger: {
    box: 'bg-danger-fill-14 border-danger-border-28',
    icon: 'text-danger-icon',
    text: 'text-danger-text-soft',
    name: 'alert',
  },
  warn: {
    box: 'bg-warn-fill border-warn-border',
    icon: 'text-warn-icon',
    text: 'text-warn',
    name: 'alert',
  },
};

type InlineAlertProps = {
  tone?: Tone;
  icon?: IconName;
  // What happened, in one line ("Agenda desconectada").
  title: string;
  // Detail or last good moment ("Última sincronização às 08:50.").
  description?: string;
  // A button to retry, when there is one.
  action?: ReactNode;
  className?: string;
};

// Discreet banner for an integration failure (DS_06 "banner de falha"): the notice stays
// inside its card and never takes the screen down. role="status" announces it politely,
// without interrupting what is being read.
export function InlineAlert({
  tone = 'danger',
  icon,
  title,
  description,
  action,
  className,
}: InlineAlertProps) {
  const style = TONES[tone];
  return (
    <div
      role="status"
      className={cx(
        'rounded-tile flex items-start gap-10 border px-14 py-10',
        style.box,
        className,
      )}
    >
      <Icon name={icon ?? style.name} size={18} className={cx('mt-1 shrink-0', style.icon)} />
      <div className="min-w-0 flex-1">
        <p className={cx('text-body-strong m-0', style.text)}>{title}</p>
        {description ? (
          <p className={cx('text-caption-state m-0', style.text)}>{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

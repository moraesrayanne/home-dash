import { CONNECTIONS_PATH } from '@hd/shared';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { CONTROL_STATES, cx, FOCUS_RING, TOUCH_TARGET } from '../components/cx.js';

type Props = { primary?: boolean; className?: string; children: ReactNode };

/** Leads to the accounts, in the settings, with the look of a `PillButton`. */
export function ConnectionsLink({ primary = false, className, children }: Props) {
  return (
    <Link
      to={CONNECTIONS_PATH}
      className={cx(
        'text-button text-text-primary rounded-button inline-flex h-36 shrink-0 items-center border px-16 whitespace-nowrap no-underline',
        TOUCH_TARGET,
        FOCUS_RING,
        CONTROL_STATES,
        primary
          ? 'bg-accent-fill-primary shadow-ring-inset border-transparent'
          : 'bg-white-a06 border-white-a16',
        className,
      )}
    >
      {children}
    </Link>
  );
}

import { Link } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { CONTROL_STATES, cx, FOCUS_RING, TOUCH_TARGET } from '../components/cx.js';
import { VIEW_LABELS, VIEW_PATHS, type View } from '../layout/views.js';
import { SettingsIcon } from './icons.js';

/**
 * Takes the place of the greeting in the header (AzulConfig). The title gets the focus when the
 * screen opens, so the screen reader says where it is and Tab goes on from here.
 */
export function SettingsHeading({ backTo }: { backTo: View }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <div className="flex min-w-0 items-center gap-16">
      <Link
        to={VIEW_PATHS[backTo]}
        aria-label={`Voltar para ${VIEW_LABELS[backTo]}`}
        className={cx(
          'rounded-circle bg-white-a08 border-white-a12 text-text-primary hover:bg-white-a16 box-border flex size-48 shrink-0 items-center justify-center border transition-colors',
          TOUCH_TARGET,
          FOCUS_RING,
          CONTROL_STATES,
        )}
      >
        <SettingsIcon name="back" size={22} strokeWidth={2.4} />
      </Link>
      <h1 ref={title} tabIndex={-1} className="text-heading-greeting m-0 outline-none">
        Configurações
      </h1>
    </div>
  );
}

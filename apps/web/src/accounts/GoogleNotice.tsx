import { Link, useRouterState } from '@tanstack/react-router';
import { Chip } from '../components/index.js';
import { cx, FOCUS_RING } from '../components/cx.js';
import { useConnectionNotice } from '../connection/index.js';
import { SETTINGS_PATHS } from '../settings/paths.js';
import { useGoogleStatus } from './use-google-status.js';

/**
 * Warns on every tab that Google has to be connected again, and leads to the section that does it.
 * Gives way to the notice about our own server.
 */
export function GoogleNotice() {
  const status = useGoogleStatus();
  const { notice } = useConnectionNotice();
  return (
    <div role="status" className="flex min-w-0">
      {status === 'needs_reauth' && notice === 'none' ? <ReconnectLink /> : null}
    </div>
  );
}

/** Not repeated in the section itself. */
function ReconnectLink() {
  const onSection = useRouterState({
    select: (s) => s.location.pathname === SETTINGS_PATHS.conexoes,
  });
  if (onSection) return null;
  return (
    <Link
      to={SETTINGS_PATHS.conexoes}
      className={cx(
        FOCUS_RING,
        'rounded-pill flex min-h-(--touch-target) items-center no-underline',
      )}
    >
      <Chip tone="warn" icon="alert">
        Google desconectado. Reconectar
      </Chip>
    </Link>
  );
}

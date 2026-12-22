import { Link, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { CONTROL_STATES, cx, FOCUS_RING, TOUCH_TARGET } from '../components/cx.js';
import { SettingsIcon } from './icons.js';
import { isSettingsPath, SETTINGS_PATH } from './paths.js';

/**
 * The gear at the end of the tab bar, on every tab. The router marks it with aria-current="page"
 * in every section. Going back unmounts the button that had the focus, so the gear takes it: the
 * keyboard and the screen reader do not start again from the top of the page.
 */
export function SettingsLink() {
  const link = useRef<HTMLAnchorElement>(null);
  const open = useRouterState({ select: (s) => isSettingsPath(s.location.pathname) });
  const wasOpen = useRef(open);

  useEffect(() => {
    const focusLost = document.activeElement === null || document.activeElement === document.body;
    if (wasOpen.current && !open && focusLost) link.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <Link
      ref={link}
      to={SETTINGS_PATH}
      aria-label="Configurações"
      className={cx(
        'rounded-circle text-text-nav hover:bg-white-a08 aria-[current=page]:bg-accent-fill-nav aria-[current=page]:text-text-on-accent aria-[current=page]:shadow-ring-inset flex size-44 items-center justify-center transition-colors',
        TOUCH_TARGET,
        FOCUS_RING,
        CONTROL_STATES,
      )}
    >
      <SettingsIcon name="gear" size={22} strokeWidth={1.8} />
    </Link>
  );
}

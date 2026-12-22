import { Link, Outlet } from '@tanstack/react-router';
import { cx, FOCUS_RING } from '../components/cx.js';
import { GlassCard } from '../components/index.js';
import { SettingsIcon } from './icons.js';
import { SETTINGS_LABELS, SETTINGS_PATHS, SETTINGS_SECTIONS } from './paths.js';

/** Menu on the left, open section on the right (AzulConfig). The title is in the header. */
export function SettingsScreen() {
  return (
    <div className="grid h-full min-h-0 grid-cols-[300px_minmax(0,1fr)] gap-18">
      <GlassCard padding="none" className="overflow-y-auto p-16">
        <nav aria-label="Seções das configurações">
          <ul className="m-0 flex list-none flex-col gap-6 p-0">
            {SETTINGS_SECTIONS.map((section) => (
              <li key={section}>
                <Link
                  to={SETTINGS_PATHS[section]}
                  className={cx(
                    FOCUS_RING,
                    'text-body-lg-medium text-text-soft rounded-toggle-lg hover:bg-white-a06 aria-[current=page]:bg-accent-fill-nav aria-[current=page]:text-text-on-accent aria-[current=page]:shadow-ring-inset flex h-(--touch-target) items-center gap-14 px-16 no-underline transition-colors aria-[current=page]:font-semibold',
                  )}
                >
                  <SettingsIcon name={section} />
                  {SETTINGS_LABELS[section]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </GlassCard>
      <Outlet />
    </div>
  );
}

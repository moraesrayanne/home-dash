import { Link } from '@tanstack/react-router';
import { cx, FOCUS_RING } from '../components/cx.js';
import { ViewIcon } from './icons.js';
import { VIEW_LABELS, VIEW_PATHS, VIEWS } from './views.js';

// Fixed tab bar (RF-02). The active tab gets aria-current="page" from the router
// and is marked by fill, bold text and the icon; color is never the only signal.
// The line has the same 18 px on both sides (the design has 6 px below, too tight with 56 px tabs).
// Each tab is at least --touch-target (56 px) tall and wide, above the 40 px of the design.
export function TabBar() {
  return (
    <nav
      aria-label="Telas do painel"
      className="flex shrink-0 items-center justify-center border-t border-white-a08 pt-18"
    >
      <ul className="m-0 flex list-none gap-4 rounded-nav border border-white-a12 bg-white-a05 p-5 backdrop-blur-[22px] backdrop-saturate-[1.4]">
        {VIEWS.map((view) => (
          <li key={view}>
            <Link
              to={VIEW_PATHS[view]}
              activeOptions={{ exact: true }}
              className={cx(
                FOCUS_RING,
                'text-nav-label text-text-nav flex h-(--touch-target) min-w-(--touch-target) items-center justify-center gap-8 rounded-nav-item px-18 no-underline transition-colors aria-[current=page]:bg-accent-fill-nav aria-[current=page]:font-semibold aria-[current=page]:text-text-on-accent aria-[current=page]:shadow-ring-inset',
              )}
            >
              <ViewIcon view={view} />
              {VIEW_LABELS[view]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

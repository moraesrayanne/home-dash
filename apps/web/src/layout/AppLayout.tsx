import { CONNECTIONS_PATH } from '@hd/shared';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { cx } from '../components/cx.js';
import { useConnectionNotice } from '../connection/index.js';
import { usePageTitle } from '../page-title.js';
import { Header } from './Header.js';
import { TabBar } from './TabBar.js';
import { useReportView } from './view-reporter.js';
import { VIEW_LABELS, viewFromPath } from './views.js';

// Fixed frame of every screen: header, content and tab bar (DS_05).
// The page never scrolls; only cards scroll inside themselves.
export function AppLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const view = viewFromPath(pathname);
  useReportView(view);
  usePageTitle(pathname === CONNECTIONS_PATH ? 'Conexões' : VIEW_LABELS[view]);
  // The last data stays on screen without a connection, but faded: it may be old.
  const { stale } = useConnectionNotice();

  return (
    <div className="flex h-full min-h-0 flex-col gap-18 overflow-hidden px-32 pt-28 pb-20">
      <Header />
      <main
        data-stale={stale || undefined}
        className={cx('min-h-0 flex-1 overflow-hidden outline-none', stale && 'stale-data')}
      >
        <Outlet />
      </main>
      <TabBar />
    </div>
  );
}

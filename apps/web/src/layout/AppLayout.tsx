import { Outlet, useRouterState } from '@tanstack/react-router';
import { Header } from './Header.js';
import { TabBar } from './TabBar.js';
import { useReportView } from './view-reporter.js';
import { viewFromPath } from './views.js';

// Fixed frame of every screen: header, content and tab bar (DS_05).
// The page never scrolls; only cards scroll inside themselves.
export function AppLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  useReportView(viewFromPath(pathname));

  return (
    <div className="flex h-full min-h-0 flex-col gap-18 overflow-hidden px-32 pt-28 pb-20">
      <Header />
      <main className="min-h-0 flex-1 overflow-hidden outline-none">
        <Outlet />
      </main>
      <TabBar />
    </div>
  );
}

import { Outlet, useRouterState } from '@tanstack/react-router';
import { useState } from 'react';
import { cx } from '../components/cx.js';
import { useConnectionNotice } from '../connection/index.js';
import { usePageTitle } from '../page-title.js';
import { isSettingsPath, settingsTitle } from '../settings/index.js';
import { Header } from './Header.js';
import { TabBar } from './TabBar.js';
import { useReportView } from './view-reporter.js';
import { tabFromPath, VIEW_LABELS } from './views.js';

// Fixed frame of every screen: header, content and tab bar (DS_05).
// The page never scrolls; only cards scroll inside themselves.
export function AppLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const tab = tabFromPath(pathname);
  // For the server, a screen that is not a tab counts as the Início.
  useReportView(tab ?? 'inicio');
  const inSettings = isSettingsPath(pathname);
  usePageTitle(inSettings ? settingsTitle(pathname) : VIEW_LABELS[tab ?? 'inicio']);
  // Where the settings go back to, whatever led to them (the gear, a notice, a card).
  const [lastTab, setLastTab] = useState(tab ?? 'inicio');
  if (tab && tab !== lastTab) setLastTab(tab);
  // The last data stays on screen without a connection, but faded: it may be old.
  // The settings have none of it, and fading them would show the theme in the wrong colors.
  const stale = useConnectionNotice().stale && !inSettings;

  return (
    <div className="flex h-full min-h-0 flex-col gap-18 overflow-hidden px-32 pt-28 pb-20">
      <Header settingsBackTo={inSettings ? lastTab : undefined} />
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

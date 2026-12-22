import { CONNECTIONS_PATH } from '@hd/shared';
import { useCallback, useState } from 'react';
import { parseConnectionsSearch } from './accounts/index.js';
import { App } from './App.js';
import { SessionGate, SessionProvider, useSession } from './auth/index.js';
import { useOutageRecovery } from './connection/index.js';
import { ToastProvider } from './notices/index.js';
import { UPLOAD_PATH } from './photos/index.js';
import { createAppRouter } from './router.js';
import { SETTINGS_PATHS } from './settings/index.js';
import { WeatherProvider } from './weather/index.js';
import { TasksProvider } from './tasks/index.js';
import { ThemeSync } from './theme/ThemeSync.js';
import { useViewReporter, WsProvider, type WsClient } from './ws/index.js';

type Router = ReturnType<typeof createAppRouter>;
/** Both lead to the Google account, the old address and the current one. */
const CONNECTIONS_ADDRESSES: string[] = [CONNECTIONS_PATH, SETTINGS_PATHS.conexoes];

type RootProps = { router?: Router; wsClient?: WsClient };

// Inside the WebSocket provider so the router's view changes reach the client.
function ConnectedApp({ router }: { router: Router }) {
  // A refused handshake looks like a dropped network to the browser, so ask over HTTP: a 401
  // leads to the login, no answer leaves the panel as it is, an answer after a long outage reloads.
  const { verify } = useSession();
  useOutageRecovery(verify);
  return <App router={router} onViewChange={useViewReporter()} />;
}

/** The whole app. The WebSocket lives inside the gate: it connects on login and closes on logout. */
export function Root({ router: given, wsClient }: RootProps) {
  const [router] = useState(() => given ?? createAppRouter());
  // A login lands on the Início, whatever the tab was, except on the pages people open by their
  // address. It is only compared with them, never used as the destination; of the result of a
  // Google connection, only the known codes go on.
  const openAfterLogin = useCallback(() => {
    const { pathname, search } = router.history.location;
    if (CONNECTIONS_ADDRESSES.includes(pathname)) {
      const result = parseConnectionsSearch(router.options.parseSearch(search));
      void router.navigate({ to: SETTINGS_PATHS.conexoes, search: result, replace: true });
      return;
    }
    void router.navigate({ to: pathname === UPLOAD_PATH ? UPLOAD_PATH : '/', replace: true });
  }, [router]);
  return (
    <SessionProvider onLogin={openAfterLogin}>
      <SessionGate>
        <WsProvider client={wsClient}>
          <ThemeSync />
          <WeatherProvider>
            <ToastProvider>
              <TasksProvider>
                <ConnectedApp router={router} />
              </TasksProvider>
            </ToastProvider>
          </WeatherProvider>
        </WsProvider>
      </SessionGate>
    </SessionProvider>
  );
}

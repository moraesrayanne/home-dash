import { useCallback, useState } from 'react';
import { App } from './App.js';
import { SessionGate, SessionProvider, useSession } from './auth/index.js';
import { useOutageRecovery } from './connection/index.js';
import { ToastProvider } from './notices/index.js';
import { createAppRouter } from './router.js';
import { useViewReporter, WsProvider, type WsClient } from './ws/index.js';

type Router = ReturnType<typeof createAppRouter>;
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
  // Every login lands on the Início, whatever the address was.
  const goHome = useCallback(() => void router.navigate({ to: '/', replace: true }), [router]);
  return (
    <SessionProvider onLogin={goHome}>
      <SessionGate>
        <WsProvider client={wsClient}>
          <ToastProvider>
            <ConnectedApp router={router} />
          </ToastProvider>
        </WsProvider>
      </SessionGate>
    </SessionProvider>
  );
}

import type { NoticePayload } from '@hd/shared';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { ViewReporter } from '../layout/view-reporter.js';
import {
  createWsClient,
  defaultWsUrl,
  type ConnectionStatus,
  type DataMessage,
  type WsClientState,
  type WsClient,
} from './client.js';
import { toWireView } from './view-map.js';

const WsContext = createContext<WsClient | null>(null);

type WsProviderProps = { children: ReactNode; client?: WsClient | undefined };

/** Owns the WebSocket connection for the whole app: opens on mount, closes on unmount. */
export function WsProvider({ children, client: given }: WsProviderProps) {
  const client = useMemo(() => given ?? createWsClient({ url: defaultWsUrl() }), [given]);
  useEffect(() => {
    client.start();
    return () => client.stop();
  }, [client]);
  return <WsContext.Provider value={client}>{children}</WsContext.Provider>;
}

function useClient(): WsClient {
  const client = useContext(WsContext);
  if (client === null) throw new Error('useWs hooks need a <WsProvider>');
  return client;
}

export function useConnectionStatus(): ConnectionStatus {
  const client = useClient();
  return useSyncExternalStore(client.subscribe, () => client.getState().status);
}

/** Last message received of a type (including the `snapshot`), or `undefined` before the first one. */
export function useLastMessage<T extends DataMessage['type']>(
  type: T,
): Extract<DataMessage, { type: T }> | undefined {
  const client = useClient();
  return useSyncExternalStore(client.subscribe, () => client.getState().messages[type]) as
    Extract<DataMessage, { type: T }> | undefined;
}

const INERT = {
  subscribe: () => () => {},
  getState: () => null,
};

/**
 * Connection status and last messages, or `null` when there is no `<WsProvider>` (isolated
 * screens in tests). The Início uses it so it renders on its own, without a socket.
 */
export function useOptionalWsState(): WsClientState | null {
  const client = useContext(WsContext);
  const source = client ?? INERT;
  return useSyncExternalStore(source.subscribe, source.getState);
}

/** `ViewReporter` for `<App onViewChange>`: sends `view.changed` to the server. */
export function useViewReporter(): ViewReporter {
  const client = useClient();
  return useMemo(() => (view) => client.reportView(toWireView(view)), [client]);
}

/** Calls `onNotice` for every `notice` the server sends. Does nothing without a `<WsProvider>`. */
export function useNoticeStream(onNotice: (notice: NoticePayload) => void): void {
  const client = useContext(WsContext);
  useEffect(() => client?.onNotice(onNotice), [client, onNotice]);
}

/**
 * Calls `onFailure` each time the socket drops or an attempt to connect fails. The browser does
 * not say why (a 401 on the handshake looks like a lost network), so the caller finds out.
 */
export function useConnectionFailure(onFailure: () => void): void {
  const client = useClient();
  useEffect(
    () =>
      client.subscribe(() => {
        const { status } = client.getState();
        // While disconnected the client only notifies when an attempt fails.
        if (status === 'reconnecting' || status === 'offline') onFailure();
      }),
    [client, onFailure],
  );
}

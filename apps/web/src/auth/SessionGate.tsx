import type { ReactNode } from 'react';
import { EmptyState, GlassCard, PillButton, Spinner } from '../components/index.js';
import { usePageTitle } from '../page-title.js';
import { LoginScreen } from './LoginScreen.js';
import { useSession } from './session.js';

/**
 * Guard of the whole panel: its children (tabs, screens, WebSocket) only exist while there is
 * a session, so nothing of the panel is drawn or requested before the login.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { status, verify } = useSession();
  if (status === 'signedIn') return children;
  if (status === 'signedOut') return <LoginScreen />;
  return <OpeningScreen failed={status === 'unreachable'} onRetry={() => void verify()} />;
}

const OPENING = 'Abrindo o painel';
const UNREACHABLE = 'Sem conexão com o servidor';

/** Before we know whether there is a session: opening, or the server did not answer. */
function OpeningScreen({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  usePageTitle(failed ? UNREACHABLE : OPENING);
  return (
    <main className="flex h-full items-center justify-center p-32">
      {/* One live region for both states: it must exist before the text changes to be read. */}
      <div role="status" className="flex max-w-full items-center justify-center gap-8">
        {failed ? (
          <GlassCard className="w-420 max-w-full">
            <EmptyState
              icon="wifi-off"
              headingAs="h1"
              title={UNREACHABLE}
              description="O painel tenta de novo sozinho e abre assim que o servidor responder."
              action={
                <PillButton icon="refresh" onClick={onRetry}>
                  Tentar agora
                </PillButton>
              }
            />
          </GlassCard>
        ) : (
          <>
            {/* No label: it would be a live region inside this one, read twice. */}
            <Spinner />
            <h1 className="text-caption text-text-secondary sr-only m-0 motion-reduce:not-sr-only">
              {OPENING}
            </h1>
          </>
        )}
      </div>
    </main>
  );
}

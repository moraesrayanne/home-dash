import type { ReactNode } from 'react';
import { EmptyState, GlassCard, PillButton, Spinner } from '../components/index.js';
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
  return (
    <main className="flex h-full items-center justify-center p-32">
      {status === 'checking' ? (
        <Spinner label="Abrindo o painel" />
      ) : (
        <GlassCard className="w-420 max-w-full">
          <EmptyState
            icon="wifi-off"
            headingAs="h2"
            title="Sem conexão com o servidor"
            description="O painel tenta de novo sozinho e abre assim que o servidor responder."
            action={
              <PillButton icon="refresh" onClick={() => void verify()}>
                Tentar agora
              </PillButton>
            }
          />
        </GlassCard>
      )}
    </main>
  );
}

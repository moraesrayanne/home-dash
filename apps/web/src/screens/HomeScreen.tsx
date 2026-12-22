import { type Health, HealthSchema } from '@hd/shared';
import { useEffect, useState } from 'react';
import { PlaceholderScreen } from './PlaceholderScreen.js';

type State = { kind: 'loading' } | { kind: 'ok'; health: Health } | { kind: 'error' };

// Provisional: besides the title it keeps proving that web, server and shared are wired together.
export function HomeScreen() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: unknown) => setState({ kind: 'ok', health: HealthSchema.parse(data) }))
      .catch(() => setState({ kind: 'error' }));
  }, []);

  return (
    <PlaceholderScreen title="Início">
      <p className="text-body text-text-secondary">
        {state.kind === 'loading' && 'Verificando o servidor...'}
        {state.kind === 'error' && 'Servidor indisponível.'}
        {state.kind === 'ok' && `Servidor: ${state.health.status} (versão ${state.health.version})`}
      </p>
    </PlaceholderScreen>
  );
}

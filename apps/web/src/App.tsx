import { type Health, HealthSchema } from '@hd/shared';
import { useEffect, useState } from 'react';

type State = { kind: 'loading' } | { kind: 'ok'; health: Health } | { kind: 'error' };

// Provisional page: it only proves that web, server and shared are wired together.
export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: unknown) => setState({ kind: 'ok', health: HealthSchema.parse(data) }))
      .catch(() => setState({ kind: 'error' }));
  }, []);

  return (
    <main>
      <h1>Central Inteligente</h1>
      {state.kind === 'loading' && <p>Verificando o servidor...</p>}
      {state.kind === 'error' && <p>Servidor indisponível.</p>}
      {state.kind === 'ok' && (
        <p>
          Servidor: {state.health.status} (versão {state.health.version})
        </p>
      )}
    </main>
  );
}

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
    <main className="flex h-full items-center justify-center p-32">
      <section className="bg-glass border-white-a12 flex flex-col gap-8 rounded-card border p-22">
        <p className="text-eyebrow text-text-secondary uppercase">Painel</p>
        <h1 className="text-heading-greeting text-text-primary">Central Inteligente</h1>
        <p className="text-body text-text-secondary">
          {state.kind === 'loading' && 'Verificando o servidor...'}
          {state.kind === 'error' && 'Servidor indisponível.'}
          {state.kind === 'ok' &&
            `Servidor: ${state.health.status} (versão ${state.health.version})`}
        </p>
      </section>
    </main>
  );
}

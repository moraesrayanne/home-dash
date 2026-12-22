import { cx } from '../../../components/cx.js';
import { Skeleton } from '../../../components/index.js';
import { CardShell } from '../CardShell.js';
import type { CardProps } from '../types.js';
import { ClimaContent } from './ClimaContent.js';

// Data of the card. Typed by the epic that fills it; the shell only needs `status`.
export type ClimaData = unknown;

// Clima: loading, empty and failure are done here; the content is `ClimaContent`.
export function ClimaCard({ status, data, mode, onRetry, className }: CardProps<ClimaData>) {
  return (
    <CardShell
      title="Clima"
      status={status}
      counter={undefined}
      className={cx('h-272 shrink-0', className)}
      onRetry={onRetry}
      retryLabel="Tentar de novo"
      empty={{ icon: 'inbox', title: 'Sem previsão', description: 'Ainda não há dados do clima.' }}
      error={{ title: 'Clima indisponível', description: 'Sem conexão com o serviço de previsão.' }}
      skeleton={
        <>
          <div className="flex items-center justify-between">
            <Skeleton width={110} height={56} radius={12} />
            <Skeleton width={60} height={60} radius={30} />
          </div>
          <Skeleton width={120} height={12} />
          <div className="grid grid-cols-6 gap-8">
            {[0, 1, 2, 3, 4, 5].map((hour) => (
              <Skeleton key={hour} width="100%" height={46} radius={10} />
            ))}
          </div>
        </>
      }
    >
      <ClimaContent data={data} mode={mode} />
    </CardShell>
  );
}

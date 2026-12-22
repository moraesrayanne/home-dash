import { cx } from '../../../components/cx.js';
import { Skeleton } from '../../../components/index.js';
import { CardShell } from '../CardShell.js';
import type { CardProps } from '../types.js';
import { CasaContent } from './CasaContent.js';

// Data of the card. Typed by the epic that fills it; the shell only needs `status`.
export type CasaData = unknown;

// Sua casa: loading, empty and failure are done here; the content is `CasaContent`.
export function CasaCard({ status, data, mode, onRetry, className }: CardProps<CasaData>) {
  return (
    <CardShell
      title="Sua casa"
      status={status}
      counter={undefined}
      className={cx('h-262 shrink-0', className)}
      onRetry={onRetry}
      retryLabel="Tentar reconectar"
      empty={{
        icon: 'inbox',
        title: 'Nenhum dispositivo',
        description: 'Adicione lâmpadas e tomadas para controlar a casa daqui.',
      }}
      soon="As luzes e tomadas vão aparecer aqui."
      error={{
        title: 'Casa indisponível',
        description: 'Não foi possível falar com os dispositivos agora.',
      }}
      skeleton={
        <div className="flex min-h-0 flex-1 flex-col justify-between">
          <div className="flex items-center gap-14">
            <Skeleton width={48} height={48} radius={14} />
            <div className="flex flex-1 flex-col gap-8">
              <Skeleton width="60%" height={16} />
              <Skeleton width="40%" height={12} />
            </div>
            <Skeleton width={56} height={32} radius={16} />
          </div>
          <Skeleton height={6} radius={3} />
          <div className="flex gap-12">
            {[0, 1, 2, 3, 4].map((color) => (
              <Skeleton key={color} width={30} height={30} radius={15} />
            ))}
          </div>
        </div>
      }
    >
      <CasaContent data={data} mode={mode} />
    </CardShell>
  );
}

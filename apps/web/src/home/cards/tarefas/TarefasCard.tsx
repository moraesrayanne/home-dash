import { cx } from '../../../components/cx.js';
import { Skeleton } from '../../../components/index.js';
import { CardShell } from '../CardShell.js';
import { SkeletonRows } from '../SkeletonRows.js';
import type { CardProps } from '../types.js';
import { TarefasContent } from './TarefasContent.js';

// Data of the card. Typed by the epic that fills it; the shell only needs `status`.
export type TarefasData = unknown;

// Para hoje: loading, empty and failure are done here; the content is `TarefasContent`.
export function TarefasCard({ status, data, mode, onRetry, className }: CardProps<TarefasData>) {
  return (
    <CardShell
      title="Para hoje"
      status={status}
      counter={status === 'empty' ? '0 / 0' : status === 'error' ? '— / —' : undefined}
      className={cx('flex-1', className)}
      onRetry={onRetry}
      retryLabel="Tentar de novo"
      empty={{
        icon: 'check',
        title: 'Nenhuma tarefa para hoje',
        description: 'Adicione algo ou aproveite o dia livre.',
      }}
      error={{ title: 'Não foi possível carregar', description: 'Suas tarefas continuam salvas.' }}
      skeleton={
        <SkeletonRows className="gap-20">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex w-full shrink-0 items-center gap-14">
              <Skeleton width={24} height={24} />
              <div className="flex flex-1 flex-col gap-6">
                <Skeleton width="65%" height={15} />
                <Skeleton width="35%" height={11} />
              </div>
            </div>
          ))}
        </SkeletonRows>
      }
    >
      <TarefasContent data={data} mode={mode} />
    </CardShell>
  );
}

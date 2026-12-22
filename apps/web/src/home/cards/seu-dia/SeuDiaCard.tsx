import { cx } from '../../../components/cx.js';
import { Skeleton } from '../../../components/index.js';
import { CardShell } from '../CardShell.js';
import { SkeletonRows } from '../SkeletonRows.js';
import type { CardProps } from '../types.js';
import { SeuDiaContent } from './SeuDiaContent.js';

// Data of the card. Typed by the epic that fills it; the shell only needs `status`.
export type SeuDiaData = unknown;

// Seu dia: loading, empty and failure are done here; the content is `SeuDiaContent`.
export function SeuDiaCard({ status, data, mode, onRetry, className }: CardProps<SeuDiaData>) {
  return (
    <CardShell
      title="Seu dia"
      icon="calendar"
      padding="card"
      status={status}
      counter={status === 'empty' ? 'Livre' : status === 'error' ? '—' : undefined}
      className={cx('flex-1', className)}
      onRetry={onRetry}
      retryLabel="Reconectar"
      empty={{
        icon: 'calendar',
        title: 'Dia livre',
        description: 'Nenhum compromisso hoje. Aproveite para descansar.',
      }}
      error={{
        title: 'Agenda desconectada',
        description: 'Não foi possível sincronizar com o Google Agenda.',
      }}
      skeleton={
        <>
          <Skeleton height={96} radius={22} />
          <Skeleton width={140} height={11} />
          <SkeletonRows className="gap-14">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex w-full shrink-0 gap-14">
                <Skeleton width={44} height={16} />
                <Skeleton width={3} height={38} radius={2} />
                <div className="flex flex-1 flex-col gap-6">
                  <Skeleton width="65%" height={16} />
                  <Skeleton width="40%" height={12} />
                </div>
              </div>
            ))}
          </SkeletonRows>
          <Skeleton height={44} radius={12} />
        </>
      }
    >
      <SeuDiaContent data={data} mode={mode} />
    </CardShell>
  );
}

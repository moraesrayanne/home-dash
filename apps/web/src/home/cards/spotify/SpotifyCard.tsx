import { cx } from '../../../components/cx.js';
import { Skeleton } from '../../../components/index.js';
import { CardShell } from '../CardShell.js';
import { SkeletonRows } from '../SkeletonRows.js';
import type { CardProps } from '../types.js';
import { SpotifyContent } from './SpotifyContent.js';

// Data of the card. Typed by the epic that fills it; the shell only needs `status`.
export type SpotifyData = unknown;

// Spotify: loading, empty and failure are done here; the content is `SpotifyContent`.
export function SpotifyCard({ status, data, mode, onRetry, className }: CardProps<SpotifyData>) {
  return (
    <CardShell
      title="Spotify"
      status={status}
      counter={undefined}
      className={cx('flex-1', className)}
      onRetry={onRetry}
      retryLabel="Conectar conta"
      empty={{
        icon: 'inbox',
        title: 'Nada tocando',
        description: 'Toque algo no Spotify do celular ou do PC e aparece aqui.',
      }}
      soon="A música que está tocando e os controles vão aparecer aqui."
      error={{
        title: 'Spotify desconectado',
        description: 'A conta precisa ser conectada de novo para mostrar a música e os controles.',
      }}
      skeleton={
        <>
          <div className="flex shrink-0 items-center gap-16">
            <Skeleton width={76} height={76} radius={14} />
            <div className="flex flex-1 flex-col gap-10">
              <Skeleton width="80%" height={20} />
              <Skeleton width="50%" height={14} />
            </div>
          </div>
          <SkeletonRows className="justify-end gap-14">
            <Skeleton height={4} radius={2} />
            <div className="flex w-full shrink-0 items-center justify-center gap-14">
              {[40, 44, 52, 44, 40].map((size, index) => (
                <Skeleton key={index} width={size} height={size} radius={size / 2} />
              ))}
            </div>
          </SkeletonRows>
        </>
      }
    >
      <SpotifyContent data={data} mode={mode} />
    </CardShell>
  );
}

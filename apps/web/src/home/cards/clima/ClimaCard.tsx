import { cx } from '../../../components/cx.js';
import { Skeleton } from '../../../components/index.js';
import { CardShell } from '../CardShell.js';
import type { LocationStatus } from '../../../weather/index.js';
import type { CardProps } from '../types.js';
import type { ClimaData } from './clima-state.js';
import { ClimaContent } from './ClimaContent.js';
import { ClimaLocationPrompt } from './ClimaLocationPrompt.js';

type ClimaCardProps = CardProps<ClimaData> & {
  // Why there is no weather in the `empty` state, which here means "no position of this device".
  location?: LocationStatus | undefined;
};

const FRAME = 'h-272 shrink-0';

// Clima: the frame of the other cards while there is no weather; `ClimaContent` when there is.
export function ClimaCard({ status, data, mode, onRetry, location, className }: ClimaCardProps) {
  if (status === 'ready' && data) {
    return <ClimaContent data={data} mode={mode} className={cx(FRAME, className)} />;
  }
  return (
    <CardShell
      title="Clima"
      status={status === 'ready' ? 'error' : status}
      className={cx(FRAME, className)}
      onRetry={onRetry}
      empty={{ content: <ClimaLocationPrompt location={location} onRetry={onRetry} /> }}
      error={{ title: 'Clima indisponível', description: 'Sem conexão com o serviço de previsão.' }}
      skeleton={
        <div className="flex min-h-0 flex-1 flex-col justify-between">
          <div className="flex items-start justify-between">
            <div className="flex flex-col gap-10">
              <Skeleton width={110} height={56} radius={12} />
              <Skeleton width={90} height={14} />
            </div>
            <div className="flex flex-col items-end gap-10">
              <Skeleton width={60} height={60} radius={30} />
              <Skeleton width={120} height={12} />
            </div>
          </div>
          <div className="border-white-a12 grid grid-cols-6 gap-10 border-t pt-14">
            {[0, 1, 2, 3, 4, 5].map((hour) => (
              <Skeleton key={hour} height={46} radius={10} />
            ))}
          </div>
        </div>
      }
    />
  );
}

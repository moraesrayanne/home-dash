import { CasaCard, ClimaCard, SeuDiaCard, SpotifyCard, TarefasCard } from './cards/index.js';
import type { HomeMode } from './cards/index.js';
import type { CardId, CardStates } from './home-mode.js';
import type { TaskActions } from '../tasks/index.js';
import type { LocationStatus } from '../weather/index.js';

type HomeGridProps = {
  states: CardStates;
  mode: HomeMode;
  // Retry per card, when there is something to retry (the hub wires them in the content epics).
  onRetry?: Partial<Record<CardId, () => void>>;
  // What the weather card says while there is no position of the device.
  location?: LocationStatus | undefined;
  // What the taps on the tasks card do. Without it the card only shows.
  taskActions?: TaskActions | undefined;
};

// Grid of the Início (DS_05): 3 columns of 393.33 px with 18 px between them; inside columns 2
// and 3 a fixed-height card (Clima 272, Casa 262) over a flexible one, with 16 px between.
// The grid fills the main area; only the cards scroll inside themselves.
export function HomeGrid({ states, mode, onRetry, location, taskActions }: HomeGridProps) {
  const props = <Id extends CardId>(id: Id) => ({
    ...(states[id] as CardStates[Id]),
    mode,
    onRetry: onRetry?.[id],
  });
  return (
    <div data-mode={mode} className="grid h-full min-h-0 grid-cols-3 gap-18">
      <SeuDiaCard {...props('seuDia')} />
      <div className="flex min-h-0 flex-col gap-16">
        <ClimaCard {...props('clima')} location={location} />
        <SpotifyCard {...props('spotify')} />
      </div>
      <div className="flex min-h-0 flex-col gap-16">
        <CasaCard {...props('casa')} />
        <TarefasCard {...props('tarefas')} actions={taskActions} />
      </div>
    </div>
  );
}

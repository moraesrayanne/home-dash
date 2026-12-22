import { HomeGrid } from '../home/HomeGrid.js';
import { readPreview } from '../home/preview.js';
import { useHomeState } from '../home/use-home-state.js';

// Início: the grid of cards. Status of each card comes from the hub messages (E2-03); the
// content of the cards arrives in the next epics.
export function HomeScreen() {
  const live = useHomeState();
  const preview = import.meta.env.DEV ? readPreview(window.location.search) : null;
  const { states, mode } = preview ?? live;
  return <HomeGrid states={states} mode={mode} location={preview?.location} />;
}

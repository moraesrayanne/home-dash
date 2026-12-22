import { Chip } from '../components/index.js';
import { useOptionalWsState } from '../ws/index.js';

// "Sem conexão com a internet" chip at the left of the clock (InicioFull_SemInternet). Shown
// only once the client has given up reconnecting (`offline`); a short drop shows nothing.
export function ConnectionChip() {
  const ws = useOptionalWsState();
  if (ws?.status !== 'offline') return null;
  return (
    <Chip tone="danger" icon="wifi-off" role="status">
      Sem conexão com a internet
    </Chip>
  );
}

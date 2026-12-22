import { Chip } from '../components/index.js';
import { useConnectionNotice } from './use-connection-notice.js';

/**
 * The one notice about the connection, in the header of every tab. The live region stays
 * mounted while empty, because one created together with its text is often not read.
 */
export function ConnectionNotice() {
  const { notice, stale } = useConnectionNotice();
  return (
    <div role="status" className="flex min-w-0">
      {notice === 'reconnecting' ? <Chip icon="refresh">Reconectando ao servidor</Chip> : null}
      {notice === 'offline' ? (
        <Chip tone="danger" icon="wifi-off">
          {stale ? 'Sem conexão, mostrando os últimos dados' : 'Sem conexão com o servidor'}
        </Chip>
      ) : null}
    </div>
  );
}

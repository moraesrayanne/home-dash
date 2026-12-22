import { formatDate, formatTime, type GoogleStatus } from '@hd/shared';
import type { TasksView } from '../../../tasks/index.js';
import type { ConnectionStatus } from '../../../ws/index.js';
import type { CardState } from '../types.js';

/** Why there is something to do about the Google account; the card leads to the accounts page. */
export type AccountProblem = Exclude<GoogleStatus, 'connected'>;

export type TarefasData = Pick<TasksView, 'tasks'> &
  Partial<Pick<TasksView, 'settling' | 'undo' | 'adding' | 'added' | 'said'>> & {
    /** The server could not refresh the list: when it is from (`null` when it does not say). */
    outdatedSince?: number | null;
    /** There is no list, because of the account. */
    connect?: AccountProblem;
    /** The list is the last one from before Google refused the account. */
    reconnect?: boolean;
  };

/**
 * State of the tasks card. `empty` is "no tasks", or, with `connect`, "no account to
 * read them from", which asks for something from the user and is not a failure.
 */
export function resolveTarefasState(
  { server, ...view }: TasksView,
  google: GoogleStatus | undefined,
  connection: ConnectionStatus,
): CardState<TarefasData> {
  if (server === 'invalid') return { status: 'error' };
  // A disconnected account is a choice of the user: the old list goes away with it.
  if (server?.data && google !== 'disconnected' && google !== 'not_configured') {
    const old = server.status === 'ok' ? {} : { outdatedSince: server.fetchedAt };
    const data = { ...view, ...old, reconnect: google === 'needs_reauth' };
    return { status: view.tasks.length === 0 ? 'empty' : 'ready', data };
  }
  const configured = server?.cause !== 'not_configured';
  const connect = google && google !== 'connected' ? google : configured ? null : 'not_configured';
  if (connect) return { status: 'empty', data: { tasks: [], connect } };
  return { status: server || connection === 'offline' ? 'error' : 'loading' };
}

/** "Atualizado às 08:10", in the time of the panel. */
export function listTime(since: number | null, now: number): string {
  if (since === null) return 'Lista desatualizada';
  const day = formatDate(since, { year: true });
  if (day === formatDate(now, { year: true })) return `Atualizado às ${formatTime(since)}`;
  return `Atualizado em ${formatDate(since)}, ${formatTime(since)}`;
}

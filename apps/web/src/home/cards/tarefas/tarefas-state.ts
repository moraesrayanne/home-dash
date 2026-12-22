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
  // The integration may know it before the message about the accounts arrives.
  const cause = server?.cause;
  const refused = cause === 'needs_reauth' || cause === 'not_configured' ? cause : undefined;
  const problem = google === undefined || google === 'connected' ? refused : google;
  // A disconnected account is a choice of the user: the old list goes away with it. Without
  // credentials there is still a list in the simulated mode.
  if (server?.data && problem !== 'disconnected') {
    const old = server.status === 'ok' ? {} : { outdatedSince: server.fetchedAt };
    const data = { ...view, ...old, reconnect: problem === 'needs_reauth' };
    return { status: view.tasks.length === 0 ? 'empty' : 'ready', data };
  }
  if (problem) return { status: 'empty', data: { tasks: [], connect: problem } };
  return { status: server || connection === 'offline' ? 'error' : 'loading' };
}

/** "Atualizado às 08:10", in the time of the panel. */
export function listTime(since: number | null, now: number): string {
  if (since === null) return 'Lista desatualizada';
  const day = formatDate(since, { year: true });
  if (day === formatDate(now, { year: true })) return `Atualizado às ${formatTime(since)}`;
  return `Atualizado em ${formatDate(since)}, ${formatTime(since)}`;
}

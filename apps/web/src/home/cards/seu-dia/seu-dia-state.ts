import {
  CalendarStateSchema,
  type Agenda,
  type CalendarState,
  type GoogleStatus,
} from '@hd/shared';
import type { ConnectionStatus } from '../../../ws/index.js';
import { accountProblem, type AccountProblem } from '../google-account.js';
import type { CardState } from '../types.js';

export type SeuDiaData = {
  agenda?: Agenda;
  /** The server could not refresh the agenda: when it is from (`null` when it does not say). */
  outdatedSince?: number | null;
  /** There is no agenda, because of the account. */
  connect?: AccountProblem;
  /** The agenda is the last one from before Google refused the account. */
  reconnect?: boolean;
  /** Time to show instead of the real one, in the development previews. */
  now?: number;
};

/** What the server sent about the calendar: `undefined` before it says anything. */
export function parseCalendar(payload: unknown): CalendarState | 'invalid' | undefined {
  if (payload === undefined) return undefined;
  const parsed = CalendarStateSchema.safeParse(payload);
  return parsed.success ? parsed.data : 'invalid';
}

/**
 * State of the card. `ready` is "there is an agenda", even without events: whether the day is free
 * depends on the clock, which the card follows. `empty` with `connect` is "no account to read from".
 */
export function resolveSeuDiaState(
  server: CalendarState | 'invalid' | undefined,
  google: GoogleStatus | undefined,
  connection: ConnectionStatus,
): CardState<SeuDiaData> {
  if (server === 'invalid') return { status: 'error' };
  const problem = accountProblem(google, server?.cause);
  // A disconnected account is a choice of the user: the old data goes away with it. Without
  // credentials there is still data in the simulated mode.
  if (server?.data && problem !== 'disconnected') {
    const old = server.status === 'ok' ? {} : { outdatedSince: server.fetchedAt };
    return {
      status: 'ready',
      data: { agenda: server.data, ...old, reconnect: problem === 'needs_reauth' },
    };
  }
  if (problem) return { status: 'empty', data: { connect: problem } };
  return { status: server || connection === 'offline' ? 'error' : 'loading' };
}

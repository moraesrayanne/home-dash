import type { GoogleStatus, IntegrationCause, IntegrationStatus } from '@hd/shared';

/** Why there is something to do about the Google account; the card leads to the accounts page. */
export type AccountProblem = Exclude<GoogleStatus, 'connected'>;

/** Problem with the account, from its own state or from what the integration says of it. */
export function accountProblem(
  google: GoogleStatus | undefined,
  cause: IntegrationCause | undefined,
): AccountProblem | undefined {
  // The integration may know it before the message about the accounts arrives.
  const refused = cause === 'needs_reauth' || cause === 'not_configured' ? cause : undefined;
  return google === undefined || google === 'connected' ? refused : google;
}

/**
 * A disconnected account is a choice of the user: the old data goes away with it. Without the
 * credentials, fresh data is the invented one of the simulated server, and is shown.
 */
export function hidesData(problem: AccountProblem | undefined, status: IntegrationStatus): boolean {
  return problem === 'disconnected' || (problem === 'not_configured' && status !== 'ok');
}

import type { GoogleStatus, IntegrationCause } from '@hd/shared';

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

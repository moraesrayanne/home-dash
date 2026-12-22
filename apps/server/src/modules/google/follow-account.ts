import type { GoogleStatus } from '@hd/shared';
import type { IntegrationRunner } from '../../platform/scheduler/index.js';

/**
 * Brings the integrations that read the Google account up to date as soon as it changes.
 * Connecting (maybe another account) and disconnecting erase what was read before.
 */
export function followGoogleAccount(
  runner: Pick<IntegrationRunner, 'restart' | 'runNow'>,
  keys: readonly string[],
  status: GoogleStatus,
): void {
  for (const key of keys) {
    // An access that ended keeps the last value on screen, with the reason.
    void (status === 'needs_reauth' ? runner.runNow(key) : runner.restart(key));
  }
}

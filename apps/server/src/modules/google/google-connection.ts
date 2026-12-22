import type { GooglePermission, GoogleStatus } from '@hd/shared';
import { NotConfiguredError, ReauthRequiredError } from '../../core/index.js';
import { DecryptionError } from '../../platform/crypto/index.js';
import type { CredentialStore } from '../../platform/db/credential-store.js';
import { GoogleOAuthError, type GoogleOAuthClient } from './google-oauth-client.js';

const PROVIDER = 'google';

/** A token this close to its end is renewed first, so it does not expire on the way. */
const EXPIRY_MARGIN_MS = 60_000;

/**
 * Answers that no new attempt can change: the token was revoked or expired, or belongs to
 * another OAuth client (the credentials of the server were replaced).
 */
const DEAD_TOKEN_CODES = new Set(['invalid_grant', 'unauthorized_client']);

/** The access ended at Google; the user has to connect again. Thrown without calling Google. */
export class GoogleReauthRequiredError extends ReauthRequiredError {
  constructor() {
    super('Google access was revoked or expired');
    this.name = 'GoogleReauthRequiredError';
  }
}

/** The user did not allow everything the panel needs. */
export class MissingPermissionsError extends Error {
  constructor(readonly missing: GooglePermission[]) {
    super('Google permissions missing');
    this.name = 'MissingPermissionsError';
  }
}

/** Only codes and outcomes: never a token or an answer of Google. */
export interface ConnectionLogger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

export interface GoogleConnectionOptions {
  /** Absent when the server has no Google credentials. */
  setup: { client: GoogleOAuthClient; credentials: CredentialStore } | undefined;
  /** Called after every change of state, to tell the tablets. */
  onChange?: (status: GoogleStatus) => void;
  logger?: ConnectionLogger;
  now?: () => number;
}

type Stored =
  { status: Exclude<GoogleStatus, 'connected'> } | { status: 'connected'; refreshToken: string };

/**
 * The Google account of the panel. The refresh token is kept encrypted in the database and the
 * access token only in memory.
 *
 * In the `credentials` table: no row is `disconnected`; a row without a refresh token is
 * `needs_reauth`, so a dead token is erased and never tried again, even after a restart.
 */
export class GoogleConnection {
  private access: { token: string; expiresAt: number } | undefined;
  private refreshing: Promise<string> | undefined;
  /** Changes with the account, so an answer about the previous one is ignored. */
  private generation = 0;
  private readonly now: () => number;

  constructor(private readonly options: GoogleConnectionOptions) {
    this.now = options.now ?? Date.now;
  }

  get client(): GoogleOAuthClient | undefined {
    return this.options.setup?.client;
  }

  status(): GoogleStatus {
    return this.read().status;
  }

  /**
   * A valid access token, renewed when needed; simultaneous calls share one renewal.
   *
   * Throws `NotConfiguredError` when there is no account (the integration runner then clears the
   * card), `GoogleReauthRequiredError` when only the user can fix it, and `GoogleOAuthError` for
   * a passing failure, which leaves the connection as it is.
   */
  async getAccessToken(): Promise<string> {
    if (this.access && this.access.expiresAt - this.now() > EXPIRY_MARGIN_MS) {
      return this.access.token;
    }
    if (this.refreshing) return this.refreshing;

    const stored = this.read();
    if (stored.status === 'needs_reauth') throw new GoogleReauthRequiredError();
    if (stored.status !== 'connected') throw new NotConfiguredError(`google is ${stored.status}`);

    const refreshing = this.refresh(stored.refreshToken).finally(() => {
      if (this.refreshing === refreshing) this.refreshing = undefined;
    });
    this.refreshing = refreshing;
    return refreshing;
  }

  /** A Google API refused this token with a 401: the next call renews it before its time. */
  discardAccessToken(token: string): void {
    if (this.access?.token === token) this.access = undefined;
  }

  /** Renews once to learn whether the access still holds. Never throws. */
  async check(): Promise<void> {
    if (this.status() !== 'connected') return;
    // The outcome is already in the state and in the log.
    await this.getAccessToken().catch(() => undefined);
  }

  /** Finishes a connection. Whatever goes wrong, the previous one stays as it was. */
  async connect(code: string, codeVerifier: string): Promise<void> {
    const { client, credentials } = this.setup();
    const requestedAt = this.now();
    const grant = await client.exchangeCode(code, codeVerifier);
    if (grant.missing.length > 0) {
      // Not used, so not left behind. With a live connection it stays: Google revokes the access
      // of the whole project, which would take that connection down too.
      if (this.status() !== 'connected') {
        await client.revoke(grant.accessToken).catch(() => undefined);
      }
      throw new MissingPermissionsError(grant.missing);
    }
    if (grant.refreshToken === undefined) throw new GoogleOAuthError('no_refresh_token');

    credentials.set(PROVIDER, { accessToken: '', refreshToken: grant.refreshToken });
    this.replaceAccount();
    this.access = {
      token: grant.accessToken,
      expiresAt: requestedAt + grant.expiresInSeconds * 1000,
    };
    this.options.logger?.info({ provider: PROVIDER }, 'account connected');
    this.changed();
  }

  /** Erases the access here, always, and then at Google. Returns whether Google confirmed. */
  async disconnect(): Promise<boolean> {
    const { client, credentials } = this.setup();
    const stored = this.read();
    credentials.delete(PROVIDER);
    this.replaceAccount();
    this.changed();

    let revoked = true;
    if (stored.status === 'connected') {
      try {
        await client.revoke(stored.refreshToken);
      } catch (err) {
        revoked = false;
        this.options.logger?.warn({ provider: PROVIDER, reason: reasonOf(err) }, 'revoke failed');
      }
    }
    this.options.logger?.info({ provider: PROVIDER, revoked }, 'account disconnected');
    return revoked;
  }

  private async refresh(refreshToken: string): Promise<string> {
    const { client, credentials } = this.setup();
    const { generation } = this;
    const requestedAt = this.now();
    let grant;
    try {
      grant = await client.refresh(refreshToken);
    } catch (err) {
      if (generation !== this.generation) return this.getAccessToken();
      const reason = reasonOf(err);
      this.options.logger?.warn({ provider: PROVIDER, reason }, 'token renewal failed');
      if (!DEAD_TOKEN_CODES.has(reason)) throw err;
      credentials.set(PROVIDER, { accessToken: '', refreshToken: null });
      this.replaceAccount();
      this.changed();
      throw new GoogleReauthRequiredError();
    }
    // Disconnected or connected again meanwhile: this token is of the previous account.
    if (generation !== this.generation) return this.getAccessToken();

    if (grant.refreshToken !== undefined) {
      credentials.set(PROVIDER, { accessToken: '', refreshToken: grant.refreshToken });
    }
    this.access = {
      token: grant.accessToken,
      expiresAt: requestedAt + grant.expiresInSeconds * 1000,
    };
    return grant.accessToken;
  }

  private read(): Stored {
    if (!this.options.setup) return { status: 'not_configured' };
    try {
      const row = this.options.setup.credentials.get(PROVIDER);
      if (!row) return { status: 'disconnected' };
      return row.refreshToken
        ? { status: 'connected', refreshToken: row.refreshToken }
        : { status: 'needs_reauth' };
    } catch (err) {
      // Written with another encryption key: only connecting again helps.
      if (err instanceof DecryptionError) return { status: 'needs_reauth' };
      throw err;
    }
  }

  private setup() {
    if (!this.options.setup) throw new NotConfiguredError('google is not_configured');
    return this.options.setup;
  }

  private replaceAccount(): void {
    this.generation += 1;
    this.access = undefined;
    this.refreshing = undefined;
  }

  private changed(): void {
    this.options.onChange?.(this.status());
  }
}

const reasonOf = (err: unknown): string => {
  if (err instanceof GoogleOAuthError) return err.code;
  return err instanceof Error ? err.name : 'unknown';
};

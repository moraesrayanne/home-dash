import { createHash } from 'node:crypto';
import type { GooglePermission } from '@hd/shared';
import { z } from 'zod';

/**
 * Google's OAuth 2.0 protocol for web servers:
 * https://developers.google.com/identity/protocols/oauth2/web-server
 * PKCE (S256) is announced in https://accounts.google.com/.well-known/openid-configuration.
 */
export const GOOGLE_AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
/** Must be registered at Google, after the origin of the panel. */
export const GOOGLE_CALLBACK_PATH = '/api/connect/google/callback';

const SCOPE_PREFIX = 'https://www.googleapis.com/auth/';
export const GOOGLE_SCOPES: Record<GooglePermission, string> = {
  calendar_events: `${SCOPE_PREFIX}calendar.events.readonly`,
  calendar_list: `${SCOPE_PREFIX}calendar.calendarlist.readonly`,
  tasks: `${SCOPE_PREFIX}tasks`,
};

const TIMEOUT_MS = 10_000;

const TokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
});

/** Error codes are lowercase words; anything else is not copied to a log. */
const ErrorResponseSchema = z.object({ error: z.string().regex(/^[a-z_]{1,40}$/) });

export interface GoogleGrant {
  accessToken: string;
  expiresInSeconds: number;
  refreshToken: string | undefined;
  /** What the user did not allow. Empty when Google does not say (a refresh may not). */
  missing: GooglePermission[];
}

/**
 * `code` is Google's error code (`invalid_grant`) or ours: `network`, `timeout`, `http_<status>`,
 * `invalid_response`. Never carries what was sent or received.
 */
export class GoogleOAuthError extends Error {
  constructor(readonly code: string) {
    super(`Google OAuth request failed: ${code}`);
    this.name = 'GoogleOAuthError';
  }
}

export interface GoogleOAuthClientOptions {
  clientId: string;
  clientSecret: string;
  publicUrl: string;
}

export class GoogleOAuthClient {
  readonly publicUrl: string;
  private readonly redirectUri: string;

  constructor(private readonly options: GoogleOAuthClientOptions) {
    this.publicUrl = options.publicUrl;
    this.redirectUri = `${options.publicUrl}${GOOGLE_CALLBACK_PATH}`;
  }

  /** Google's screen, where the user allows the access. */
  authorizationUrl(state: string, codeVerifier: string): string {
    const params = new URLSearchParams({
      client_id: this.options.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: Object.values(GOOGLE_SCOPES).join(' '),
      state,
      code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
      code_challenge_method: 'S256',
      // Together they make Google send a refresh token every time, also when connecting again.
      access_type: 'offline',
      prompt: 'consent',
    });
    return `${GOOGLE_AUTHORIZATION_URL}?${params}`;
  }

  exchangeCode(code: string, codeVerifier: string): Promise<GoogleGrant> {
    return this.requestToken({
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      redirect_uri: this.redirectUri,
    });
  }

  refresh(refreshToken: string): Promise<GoogleGrant> {
    return this.requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  /** Ends the access at Google. A token that is already dead counts as revoked. */
  async revoke(token: string): Promise<void> {
    try {
      await this.post(GOOGLE_REVOKE_URL, { token });
    } catch (err) {
      if (!(err instanceof GoogleOAuthError && err.code === 'invalid_token')) throw err;
    }
  }

  private async requestToken(params: Record<string, string>): Promise<GoogleGrant> {
    const { clientId, clientSecret } = this.options;
    const body = await this.post(GOOGLE_TOKEN_URL, {
      ...params,
      client_id: clientId,
      client_secret: clientSecret,
    });
    const parsed = TokenResponseSchema.safeParse(body);
    if (!parsed.success) throw new GoogleOAuthError('invalid_response');
    const { access_token, expires_in, refresh_token, scope } = parsed.data;
    const granted = scope?.split(' ');
    return {
      accessToken: access_token,
      expiresInSeconds: expires_in,
      refreshToken: refresh_token,
      missing: granted
        ? (Object.keys(GOOGLE_SCOPES) as GooglePermission[]).filter(
            (permission) => !granted.includes(GOOGLE_SCOPES[permission]),
          )
        : [],
    };
  }

  /** The JSON answer, or undefined when the body is not JSON. */
  private async post(url: string, params: Record<string, string>): Promise<unknown> {
    let response: Response;
    let text: string;
    try {
      response = await fetch(url, {
        method: 'POST',
        // Sent as application/x-www-form-urlencoded.
        body: new URLSearchParams(params),
        // A redirect would hand the secret to another address.
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await response.text();
    } catch (err) {
      const timedOut = err instanceof Error && err.name === 'TimeoutError';
      throw new GoogleOAuthError(timedOut ? 'timeout' : 'network');
    }

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      // The parser message quotes the text: it is not passed along.
      body = undefined;
    }
    if (response.ok) return body;

    // A 5xx or 429 is about the moment, whatever its body says.
    const refused = response.status < 500 && response.status !== 429;
    const error = refused ? ErrorResponseSchema.safeParse(body) : undefined;
    throw new GoogleOAuthError(error?.success ? error.data.error : `http_${response.status}`);
  }
}

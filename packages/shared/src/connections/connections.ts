import { z } from 'zod';

/**
 * Accounts connected to the panel (E6-02). Only the state goes to the web app: never a token, the
 * account e-mail or anything Google answered.
 *
 * - `not_configured`: the server has no Google credentials.
 * - `disconnected`: ready to connect.
 * - `connected`: there is a refresh token and Google has not refused it.
 * - `needs_reauth`: Google refused it (revoked or expired); only connecting again fixes it.
 */
export const GOOGLE_STATUSES = [
  'not_configured',
  'disconnected',
  'connected',
  'needs_reauth',
] as const;
export const GoogleStatusSchema = z.enum(GOOGLE_STATUSES);
export type GoogleStatus = z.infer<typeof GoogleStatusSchema>;

/** Payload of `connections.updated` and the `connections` key of the `snapshot`. */
export const ConnectionsSchema = z.object({ google: z.object({ status: GoogleStatusSchema }) });
export type Connections = z.infer<typeof ConnectionsSchema>;

/** Answer of `POST /api/connect/google/disconnect`. */
export const GoogleDisconnectResponseSchema = z.object({
  /** False when Google could not be told: the access may still be listed in the account. */
  revoked: z.boolean(),
});
export type GoogleDisconnectResponse = z.infer<typeof GoogleDisconnectResponseSchema>;

/**
 * Address of the web app where a connection ends, whatever its result. It leads to the section
 * Conexões of the settings.
 */
export const CONNECTIONS_PATH = '/conexoes';
/** Opened as a page (not fetched): answers with a redirect to Google. */
export const GOOGLE_START_PATH = '/api/connect/google/start';

/** What the user has to allow on Google's screen. */
export const GOOGLE_PERMISSIONS = ['calendar_events', 'calendar_list', 'tasks'] as const;
export const GooglePermissionSchema = z.enum(GOOGLE_PERMISSIONS);
export type GooglePermission = z.infer<typeof GooglePermissionSchema>;

/**
 * Why a connection did not work, as `/conexoes?google=<code>`. Fixed codes: nothing that came in
 * the return from Google is ever copied to the address.
 */
export const GOOGLE_CONNECT_ERRORS = [
  'denied',
  'missing_permissions',
  'invalid_return',
  'wrong_address',
  'bad_credentials',
  'failed',
] as const;
export const GoogleConnectErrorSchema = z.enum(GOOGLE_CONNECT_ERRORS);
export type GoogleConnectError = z.infer<typeof GoogleConnectErrorSchema>;

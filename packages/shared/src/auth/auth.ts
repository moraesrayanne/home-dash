import { z } from 'zod';

/** Name of the session cookie. HttpOnly: the web app never reads it. */
export const SESSION_COOKIE = 'hd_session';

/**
 * Header the web app sends on every request that changes state (POST, PUT, PATCH, DELETE).
 * A cross-site form cannot set a custom header, so its absence means the request is not ours.
 */
export const CSRF_HEADER = 'x-hd-csrf';
export const CSRF_HEADER_VALUE = '1';

export const MAX_DEVICE_LABEL_LENGTH = 60;

/** Upper bound only: the password policy is enforced when the password is created, not here. */
const MAX_LOGIN_PASSWORD_LENGTH = 1024;

export const LoginRequestSchema = z.object({
  password: z.string().min(1).max(MAX_LOGIN_PASSWORD_LENGTH),
  /** Name of the device shown in the list of sessions (e.g. "Tablet da sala"). */
  deviceLabel: z.string().trim().min(1).max(MAX_DEVICE_LABEL_LENGTH).optional(),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/** What the web app may know about the current login. Never carries the token. */
export const SessionInfoSchema = z.object({
  deviceLabel: z.string(),
  /** Unix epoch in milliseconds. */
  createdAt: z.number().int(),
  lastSeen: z.number().int(),
  /** When the login ends if the device is not used again. */
  expiresAt: z.number().int(),
});

export type SessionInfo = z.infer<typeof SessionInfoSchema>;

/** Answer of `POST /api/auth/login` and `GET /api/auth/me`. */
export const AuthStateSchema = z.object({
  authenticated: z.literal(true),
  session: SessionInfoSchema,
});

export type AuthState = z.infer<typeof AuthStateSchema>;

/** Answer of `POST /api/auth/logout-all`. */
export const LogoutAllResponseSchema = z.object({ sessionsClosed: z.number().int().min(0) });

export type LogoutAllResponse = z.infer<typeof LogoutAllResponseSchema>;

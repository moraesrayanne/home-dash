import { AuthStateSchema } from '@hd/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { apiRequest, HttpError, onUnauthorized } from '../api/index.js';
import { backoffDelay } from '../ws/backoff.js';

/**
 * `checking`: asking the server at startup. `unreachable`: it did not answer, so we do not know
 * yet (keeps trying). `signedOut`: the server said there is no session. `signedIn`: only a 401
 * takes it away, never a network failure.
 */
export type SessionStatus = 'checking' | 'unreachable' | 'signedOut' | 'signedIn';

type Session = {
  status: SessionStatus;
  /** Signed out by the server while the panel was in use, so the login screen can say why. */
  expired: boolean;
  /** Rejects with `HttpError` or `UnreachableError`; the password is sent and forgotten. */
  login: (password: string) => Promise<void>;
  /** Ends the login of this device. Rejects like `login`, and then the session goes on. */
  logout: () => Promise<void>;
  /** Asks the server whether the session still holds: `true` only if it answered yes. Never rejects. */
  verify: () => Promise<boolean>;
};

const SessionContext = createContext<Session | null>(null);

/**
 * The WebSocket cannot renew the cookie (only an HTTP answer can), and a wall panel may go
 * weeks without any other request. Asking twice a day keeps the login alive.
 */
export const KEEP_ALIVE_MS = 12 * 60 * 60_000;

type SessionProviderProps = {
  children: ReactNode;
  /** Runs right after a successful login, before the panel shows up. */
  onLogin?: () => void;
};

export function SessionProvider({ children, onLogin }: SessionProviderProps) {
  const [{ status, expired }, setSession] = useState<{ status: SessionStatus; expired: boolean }>({
    status: 'checking',
    expired: false,
  });
  const [failures, setFailures] = useState(0);

  const check = useCallback(
    (signal?: AbortSignal): Promise<boolean> =>
      apiRequest('/api/auth/me', AuthStateSchema, { signal }).then(
        () => {
          if (signal?.aborted) return false;
          // Never brings back a session that ended while this answer was on its way.
          setSession((now) => (now.status === 'signedOut' ? now : { ...now, status: 'signedIn' }));
          return true;
        },
        (error: unknown) => {
          // The 401 was already handled by `onUnauthorized`.
          if (signal?.aborted || (error instanceof HttpError && error.status === 401)) return false;
          setSession((now) =>
            now.status === 'checking' ? { ...now, status: 'unreachable' } : now,
          );
          setFailures((count) => count + 1);
          return false;
        },
      ),
    [],
  );

  useEffect(
    () =>
      onUnauthorized(() => {
        setSession((now) => ({
          status: 'signedOut',
          expired: now.expired || now.status === 'signedIn',
        }));
      }),
    [],
  );

  useEffect(() => {
    const abort = new AbortController();
    void check(abort.signal);
    return () => abort.abort();
  }, [check]);

  // Not known yet: keep asking, with the same growing wait as the WebSocket.
  useEffect(() => {
    if (status !== 'unreachable') return;
    const abort = new AbortController();
    const retry = () => void check(abort.signal);
    const timer = setTimeout(retry, backoffDelay(failures - 1));
    window.addEventListener('online', retry);
    return () => {
      abort.abort();
      clearTimeout(timer);
      window.removeEventListener('online', retry);
    };
  }, [status, failures, check]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    const timer = setInterval(() => void check(), KEEP_ALIVE_MS);
    return () => clearInterval(timer);
  }, [status, check]);

  const login = useCallback(
    async (password: string) => {
      await apiRequest('/api/auth/login', AuthStateSchema, {
        method: 'POST',
        body: { password },
        isLogin: true,
      });
      onLogin?.();
      setSession({ status: 'signedIn', expired: false });
    },
    [onLogin],
  );

  const logout = useCallback(async () => {
    // Only the server can take the cookie away: it is HttpOnly.
    await apiRequest('/api/auth/logout', null, { method: 'POST' });
    setSession({ status: 'signedOut', expired: false });
  }, []);

  const verify = useCallback(() => check(), [check]);
  const value = useMemo(
    () => ({ status, expired, login, logout, verify }),
    [status, expired, login, logout, verify],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (session === null) throw new Error('useSession needs a <SessionProvider>');
  return session;
}

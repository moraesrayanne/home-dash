/** Hashes and checks passwords. The only way the rest of the server touches a password. */
export interface PasswordHasher {
  /** Returns a self-describing encoded hash (algorithm, parameters and salt included). */
  hash(password: string): Promise<string>;
  /** True only if `password` matches `encoded`. A malformed `encoded` is a mismatch, not an error. */
  verify(password: string, encoded: string): Promise<boolean>;
}

/** Where the single account lives. Implementations never log the hash. */
export interface AccountStore {
  hasAccount(): boolean;
  /** Stores the hash of the (only) account. */
  setPasswordHash(encoded: string): void;
  getPasswordHash(): string | undefined;
  /** Ends every login. Returns how many sessions were closed. */
  deleteAllSessions(): number;
}

/** One login of a device. `id` is the SHA-256 of the session token, never the token itself. */
export interface StoredSession {
  id: string;
  deviceLabel: string;
  createdAt: number;
  lastSeen: number;
}

/** Where the logins live. Implementations only ever see the hash of a token. */
export interface SessionStore {
  create(session: StoredSession): void;
  find(id: string): StoredSession | undefined;
  touch(id: string, lastSeen: number): void;
  /** Returns true if the session existed. */
  delete(id: string): boolean;
  deleteAll(): number;
  /** Removes sessions created before `createdBefore` or unused since `seenBefore`. */
  deleteExpired(createdBefore: number, seenBefore: number): number;
}

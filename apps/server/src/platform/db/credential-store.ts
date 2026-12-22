import { eq } from 'drizzle-orm';
import type { SecretCipher } from '../crypto/index.js';
import type { Db } from './client.js';
import { credentials } from './schema.js';

export interface Credential {
  accessToken: string;
  refreshToken?: string | null;
  /** Epoch milliseconds when the access token expires, if known. */
  expiresAt?: number | null;
}

/** Tokens per provider (google, spotify, tuya, connectlife), encrypted at rest. */
export interface CredentialStore {
  get(provider: string): Credential | undefined;
  set(provider: string, credential: Credential): void;
  delete(provider: string): void;
}

// The provider and the field are authenticated with the ciphertext: swapping values
// between rows or between access and refresh token is detected.
const aad = (provider: string, field: 'access' | 'refresh') => `credentials:${provider}:${field}`;

export function createCredentialStore(db: Db, cipher: SecretCipher): CredentialStore {
  return {
    get(provider) {
      const row = db.select().from(credentials).where(eq(credentials.provider, provider)).get();
      if (!row) return undefined;
      return {
        accessToken: cipher.decrypt(row.accessToken, aad(provider, 'access')),
        refreshToken:
          row.refreshToken === null
            ? null
            : cipher.decrypt(row.refreshToken, aad(provider, 'refresh')),
        expiresAt: row.expiresAt,
      };
    },

    set(provider, credential) {
      const values = {
        provider,
        accessToken: cipher.encrypt(credential.accessToken, aad(provider, 'access')),
        refreshToken:
          credential.refreshToken == null
            ? null
            : cipher.encrypt(credential.refreshToken, aad(provider, 'refresh')),
        expiresAt: credential.expiresAt ?? null,
      };
      db.insert(credentials)
        .values(values)
        .onConflictDoUpdate({ target: credentials.provider, set: values })
        .run();
    },

    delete(provider) {
      db.delete(credentials).where(eq(credentials.provider, provider)).run();
    },
  };
}

/**
 * Key rotation: decrypts every row with the old cipher and encrypts it again with the new one,
 * in a single transaction (all or nothing). Returns how many providers were re-encrypted.
 */
export function reencryptCredentials(db: Db, from: SecretCipher, to: SecretCipher): number {
  return db.transaction((tx) => {
    const rows = tx.select().from(credentials).all();
    for (const row of rows) {
      const access = from.decrypt(row.accessToken, aad(row.provider, 'access'));
      const refresh =
        row.refreshToken === null
          ? null
          : from.decrypt(row.refreshToken, aad(row.provider, 'refresh'));
      tx.update(credentials)
        .set({
          accessToken: to.encrypt(access, aad(row.provider, 'access')),
          refreshToken: refresh === null ? null : to.encrypt(refresh, aad(row.provider, 'refresh')),
        })
        .where(eq(credentials.provider, row.provider))
        .run();
    }
    return rows.length;
  });
}

import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAesGcmCipher, DecryptionError } from '../crypto/index.js';
import { createCapturedLogger } from '../logger/index.js';
import { createCredentialStore, reencryptCredentials } from './credential-store.js';
import { openAndMigrate, type DbHandle } from './index.js';
import { credentials } from './schema.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const ACCESS = 'synthetic-access-token-AAA';
const REFRESH = 'synthetic-refresh-token-BBB';

let dir: string;
let handle: DbHandle;
const cipher = createAesGcmCipher(randomBytes(32));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hd-cred-'));
  handle = openAndMigrate(join(dir, 'app.db'), MIGRATIONS);
});
afterEach(() => {
  handle.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('credential store', () => {
  it('stores, reads, replaces and deletes by provider', () => {
    const store = createCredentialStore(handle.db, cipher);
    expect(store.get('google')).toBeUndefined();

    store.set('google', { accessToken: ACCESS, refreshToken: REFRESH, expiresAt: 1000 });
    expect(store.get('google')).toEqual({
      accessToken: ACCESS,
      refreshToken: REFRESH,
      expiresAt: 1000,
    });

    store.set('google', { accessToken: 'new' });
    expect(store.get('google')).toEqual({
      accessToken: 'new',
      refreshToken: null,
      expiresAt: null,
    });

    store.set('spotify', { accessToken: 'other' });
    store.delete('google');
    expect(store.get('google')).toBeUndefined();
    expect(store.get('spotify')?.accessToken).toBe('other');
  });

  it('keeps no token in plain text in the database file (including the WAL)', () => {
    const store = createCredentialStore(handle.db, cipher);
    store.set('google', { accessToken: ACCESS, refreshToken: REFRESH });

    const row = handle.db.select().from(credentials).get()!;
    expect(row.accessToken).not.toContain(ACCESS);
    expect(row.refreshToken).not.toContain(REFRESH);

    // Flushes the WAL into the main file, then reads every file as raw bytes.
    handle.sqlite.pragma('wal_checkpoint(TRUNCATE)');
    for (const name of readdirSync(dir)) {
      const bytes = readFileSync(join(dir, name)).toString('latin1');
      expect(bytes).not.toContain(ACCESS);
      expect(bytes).not.toContain(REFRESH);
    }
  });

  it('writes a new IV on every write of the same value', () => {
    const store = createCredentialStore(handle.db, cipher);
    store.set('google', { accessToken: ACCESS });
    const first = handle.db.select().from(credentials).get()!.accessToken;
    store.set('google', { accessToken: ACCESS });
    expect(handle.db.select().from(credentials).get()!.accessToken).not.toBe(first);
  });

  it('fails to read with the wrong key', () => {
    createCredentialStore(handle.db, cipher).set('google', { accessToken: ACCESS });
    const other = createCredentialStore(handle.db, createAesGcmCipher(randomBytes(32)));
    expect(() => other.get('google')).toThrow(DecryptionError);
  });

  it('detects a stored value that was altered in the database', () => {
    const store = createCredentialStore(handle.db, cipher);
    store.set('google', { accessToken: ACCESS });
    const token = handle.db.select().from(credentials).get()!.accessToken;
    const parts = token.split('.');
    const data = Buffer.from(parts[3]!, 'base64url');
    data[0] = data[0]! ^ 1;
    parts[3] = data.toString('base64url');
    handle.sqlite.prepare('UPDATE credentials SET access_token = ?').run(parts.join('.'));
    expect(() => store.get('google')).toThrow(DecryptionError);
  });

  it('rejects values moved to another provider or field', () => {
    const store = createCredentialStore(handle.db, cipher);
    store.set('google', { accessToken: ACCESS, refreshToken: REFRESH });
    store.set('spotify', { accessToken: 'x' });
    const google = handle.db
      .select()
      .from(credentials)
      .all()
      .find((r) => r.provider === 'google')!;

    handle.sqlite
      .prepare("UPDATE credentials SET access_token = ? WHERE provider = 'spotify'")
      .run(google.accessToken);
    expect(() => store.get('spotify')).toThrow(DecryptionError);

    handle.sqlite
      .prepare("UPDATE credentials SET access_token = ? WHERE provider = 'google'")
      .run(google.refreshToken);
    expect(() => store.get('google')).toThrow(DecryptionError);
  });

  it('does not leak tokens in the log, even when a credential is logged by mistake', () => {
    const store = createCredentialStore(handle.db, cipher);
    store.set('google', { accessToken: ACCESS, refreshToken: REFRESH });
    const { logger, lines } = createCapturedLogger();

    logger.info({ credential: store.get('google') }, 'loaded');
    logger.info(store.get('google'), 'loaded flat');
    const wrong = createCredentialStore(handle.db, createAesGcmCipher(randomBytes(32)));
    try {
      wrong.get('google');
    } catch (err) {
      logger.error({ err }, 'decrypt failed');
    }

    const output = lines().join('\n');
    expect(output).toContain('decrypt failed');
    expect(output).not.toContain(ACCESS);
    expect(output).not.toContain(REFRESH);
  });

  it('re-encrypts every row with a new key, and the old key stops working', () => {
    const oldCipher = cipher;
    const newCipher = createAesGcmCipher(randomBytes(32));
    const store = createCredentialStore(handle.db, oldCipher);
    store.set('google', { accessToken: ACCESS, refreshToken: REFRESH, expiresAt: 5 });
    store.set('spotify', { accessToken: 'sp' });

    expect(reencryptCredentials(handle.db, oldCipher, newCipher)).toBe(2);

    const rotated = createCredentialStore(handle.db, newCipher);
    expect(rotated.get('google')).toEqual({
      accessToken: ACCESS,
      refreshToken: REFRESH,
      expiresAt: 5,
    });
    expect(rotated.get('spotify')?.accessToken).toBe('sp');
    expect(() => store.get('google')).toThrow(DecryptionError);
  });

  it('rotation is all or nothing when a row cannot be decrypted', () => {
    const newCipher = createAesGcmCipher(randomBytes(32));
    const store = createCredentialStore(handle.db, cipher);
    store.set('google', { accessToken: ACCESS });
    store.set('spotify', { accessToken: 'sp' });
    handle.sqlite
      .prepare("UPDATE credentials SET access_token = 'garbage' WHERE provider = 'spotify'")
      .run();
    const before = handle.db.select().from(credentials).all();

    expect(() => reencryptCredentials(handle.db, cipher, newCipher)).toThrow(DecryptionError);
    expect(handle.db.select().from(credentials).all()).toEqual(before);
  });
});

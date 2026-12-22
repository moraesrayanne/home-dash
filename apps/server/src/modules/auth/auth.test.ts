import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openAndMigrate, schema, type DbHandle } from '../../platform/db/index.js';
import { createCapturedLogger } from '../../platform/logger/index.js';
import { AccountError, AccountService } from './account-service.js';
import {
  checkPasswordStrength,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from './password-policy.js';
import { Argon2Hasher, DEFAULT_ARGON2_PARAMS } from './providers/argon2-hasher.js';
import { PASSWORD_HASH_KEY, SqliteAccountStore } from './providers/sqlite-account-store.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
// Cheap parameters keep the suite fast; the defaults are checked on their own below.
const FAST = { memory: 64, passes: 1, parallelism: 1 };
const PASSWORD = 'synthetic passphrase for tests';

describe('Argon2Hasher', () => {
  it('uses argon2id with the OWASP parameters by default', async () => {
    const encoded = await new Argon2Hasher().hash(PASSWORD);
    expect(encoded).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/);
    expect(DEFAULT_ARGON2_PARAMS).toEqual({ memory: 19456, passes: 2, parallelism: 1 });
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const hasher = new Argon2Hasher(FAST);
    const encoded = await hasher.hash(PASSWORD);
    expect(await hasher.verify(PASSWORD, encoded)).toBe(true);
    expect(await hasher.verify(`${PASSWORD}!`, encoded)).toBe(false);
    expect(await hasher.verify('', encoded)).toBe(false);
  });

  it('does not contain the password and uses a new salt every time', async () => {
    const hasher = new Argon2Hasher(FAST);
    const a = await hasher.hash(PASSWORD);
    const b = await hasher.hash(PASSWORD);
    expect(a).not.toContain(PASSWORD);
    expect(a).not.toBe(b);
  });

  it('verifies a hash made with other parameters (they are read from the hash)', async () => {
    const encoded = await new Argon2Hasher({ memory: 128, passes: 2, parallelism: 2 }).hash(
      PASSWORD,
    );
    expect(await new Argon2Hasher(FAST).verify(PASSWORD, encoded)).toBe(true);
  });

  it('treats a malformed or abusive hash as a mismatch, never as an error', async () => {
    const hasher = new Argon2Hasher(FAST);
    for (const bad of [
      '',
      'plain text',
      '$argon2i$v=19$m=64,t=1,p=1$c2FsdHNhbHQ$aGFzaGhhc2g',
      '$argon2id$v=16$m=64,t=1,p=1$c2FsdHNhbHQ$aGFzaGhhc2g',
      '$argon2id$v=19$m=99999999,t=1,p=1$c2FsdHNhbHQ$aGFzaGhhc2g',
      '$argon2id$v=19$m=64,t=999,p=1$c2FsdHNhbHQ$aGFzaGhhc2g',
    ]) {
      expect(await hasher.verify(PASSWORD, bad)).toBe(false);
    }
  });
});

describe('password policy', () => {
  it('requires a long password and accepts letters of any kind', () => {
    expect(checkPasswordStrength('short')).toBe('too-short');
    expect(checkPasswordStrength('a'.repeat(MIN_PASSWORD_LENGTH - 1))).toBe('too-short');
    expect(checkPasswordStrength('a'.repeat(MIN_PASSWORD_LENGTH))).toBeUndefined();
    expect(checkPasswordStrength('   '.repeat(10))).toBe('blank');
    expect(checkPasswordStrength('a'.repeat(MAX_PASSWORD_LENGTH + 1))).toBe('too-long');
    // Characters, not UTF-16 units: 12 accented letters are enough.
    expect(checkPasswordStrength('ação-é-ç-ã-ô')).toBeUndefined();
  });
});

describe('AccountService with SQLite', () => {
  let dir: string;
  let handle: DbHandle;
  let service: AccountService;
  let store: SqliteAccountStore;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hd-auth-'));
    handle = openAndMigrate(join(dir, 'app.db'), MIGRATIONS);
    store = new SqliteAccountStore(handle.db);
    service = new AccountService(store, new Argon2Hasher(FAST));
  });
  afterEach(() => {
    handle.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates the account and the password matches; the stored value is a hash', async () => {
    await service.createAccount(PASSWORD);
    expect(await service.verifyPassword(PASSWORD)).toBe(true);
    expect(await service.verifyPassword('another synthetic phrase')).toBe(false);
    const stored = handle.sqlite
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get(PASSWORD_HASH_KEY) as { value: string };
    expect(stored.value.startsWith('$argon2id$')).toBe(true);
    expect(stored.value).not.toContain(PASSWORD);
  });

  it('refuses a weak password and a second account', async () => {
    await expect(service.createAccount('short')).rejects.toBeInstanceOf(AccountError);
    expect(store.hasAccount()).toBe(false);
    await service.createAccount(PASSWORD);
    await expect(service.createAccount('a second long passphrase')).rejects.toThrow(
      /already exists/,
    );
    expect(await service.verifyPassword(PASSWORD)).toBe(true);
  });

  it('reset-password changes the password and ends every session', async () => {
    await service.createAccount(PASSWORD);
    const now = Date.now();
    handle.db
      .insert(schema.sessions)
      .values([
        { id: 's1', deviceLabel: 'Tablet', createdAt: now, lastSeen: now },
        { id: 's2', deviceLabel: 'Phone', createdAt: now, lastSeen: now },
      ])
      .run();

    const result = await service.resetPassword('a brand new synthetic phrase');

    expect(result.sessionsClosed).toBe(2);
    expect(handle.db.select().from(schema.sessions).all()).toEqual([]);
    expect(await service.verifyPassword(PASSWORD)).toBe(false);
    expect(await service.verifyPassword('a brand new synthetic phrase')).toBe(true);
  });

  it('reset-password with a weak password changes nothing, sessions included', async () => {
    await service.createAccount(PASSWORD);
    handle.db
      .insert(schema.sessions)
      .values({ id: 's1', deviceLabel: 'Tablet', createdAt: 1, lastSeen: 1 })
      .run();
    await expect(service.resetPassword('short')).rejects.toBeInstanceOf(AccountError);
    expect(await service.verifyPassword(PASSWORD)).toBe(true);
    expect(handle.db.select().from(schema.sessions).all()).toHaveLength(1);
  });

  it('reset-password without an account fails', async () => {
    await expect(service.resetPassword(PASSWORD)).rejects.toThrow(/no account/);
  });

  it('never puts the password in the logs, even if someone logs the objects around it', async () => {
    const { logger, lines } = createCapturedLogger();
    await service.createAccount(PASSWORD);
    logger.info({ password: PASSWORD, nested: { password: PASSWORD } }, 'account created');
    expect(lines().join('\n')).not.toContain(PASSWORD);
  });
});

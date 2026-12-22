import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AccountService,
  AgentTokenService,
  Argon2Hasher,
  SqliteAccountStore,
  SqliteAgentTokenStore,
} from '../modules/auth/index.js';
import { openAndMigrate, schema, type DbHandle } from '../platform/db/index.js';
import { runCli, type CliDeps } from './command.js';
import type { Prompter } from './prompt.js';

const MIGRATIONS = fileURLToPath(new URL('../../drizzle', import.meta.url));
const PASSWORD = 'synthetic passphrase for tests';

const fakePrompt = (answers: string[], interactive = true): Prompter => ({
  interactive,
  readSecret: () => Promise.resolve(answers.shift() ?? ''),
});

describe('cli', () => {
  let dir: string;
  let handle: DbHandle;
  let out: string[];
  let err: string[];
  let opened: number;
  let closed: number;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hd-cli-'));
    handle = openAndMigrate(join(dir, 'app.db'), MIGRATIONS);
    out = [];
    err = [];
    opened = 0;
    closed = 0;
  });
  afterEach(() => {
    handle.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const deps = (prompt: Prompter): CliDeps => ({
    version: '1.2.3',
    prompt,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    openAgentTokens: () => ({
      service: new AgentTokenService(new SqliteAgentTokenStore(handle.db)),
      close: () => {
        closed += 1;
      },
    }),
    openAccounts: () => {
      opened += 1;
      return {
        service: new AccountService(
          new SqliteAccountStore(handle.db),
          new Argon2Hasher({ memory: 64, passes: 1, parallelism: 1 }),
        ),
        close: () => {
          closed += 1;
        },
      };
    },
  });
  const verify = (password: string) =>
    new AccountService(
      new SqliteAccountStore(handle.db),
      new Argon2Hasher({ memory: 64, passes: 1, parallelism: 1 }),
    ).verifyPassword(password);

  it('version prints the version and does not open the database', async () => {
    expect(await runCli(['version'], deps(fakePrompt([])))).toBe(0);
    expect(out).toEqual(['1.2.3']);
    expect(opened).toBe(0);
  });

  it('create-user creates the account from the prompt and the password matches', async () => {
    expect(await runCli(['create-user'], deps(fakePrompt([PASSWORD, PASSWORD])))).toBe(0);
    expect(out).toEqual(['Account created.']);
    expect(await verify(PASSWORD)).toBe(true);
    expect(closed).toBe(1);
  });

  it('create-user accepts the password from piped input (a single read, no confirmation)', async () => {
    expect(await runCli(['create-user'], deps(fakePrompt([PASSWORD], false)))).toBe(0);
    expect(await verify(PASSWORD)).toBe(true);
  });

  it('create-user stops when the confirmation differs, without touching the database', async () => {
    expect(
      await runCli(['create-user'], deps(fakePrompt([PASSWORD, 'something else entirely']))),
    ).toBe(1);
    expect(err).toEqual(['The passwords do not match.']);
    expect(opened).toBe(0);
  });

  it('create-user reports a weak password and an existing account', async () => {
    expect(await runCli(['create-user'], deps(fakePrompt(['short', 'short'])))).toBe(1);
    expect(err[0]).toMatch(/at least 12/);
    expect(await runCli(['create-user'], deps(fakePrompt([PASSWORD, PASSWORD])))).toBe(0);
    expect(await runCli(['create-user'], deps(fakePrompt([PASSWORD, PASSWORD])))).toBe(1);
    expect(err.at(-1)).toMatch(/already exists/);
    expect(closed).toBe(3);
  });

  it('reset-password changes the password and reports the closed sessions', async () => {
    await runCli(['create-user'], deps(fakePrompt([PASSWORD, PASSWORD])));
    handle.db
      .insert(schema.sessions)
      .values({ id: 's1', deviceLabel: 'Tablet', createdAt: 1, lastSeen: 1 })
      .run();
    const next = 'the new synthetic passphrase';
    expect(await runCli(['reset-password'], deps(fakePrompt([next, next])))).toBe(0);
    expect(out.at(-1)).toBe('Password changed. Sessions closed: 1.');
    expect(await verify(next)).toBe(true);
    expect(await verify(PASSWORD)).toBe(false);
    expect(handle.db.select().from(schema.sessions).all()).toEqual([]);
  });

  it('reset-password without an account fails', async () => {
    expect(await runCli(['reset-password'], deps(fakePrompt([PASSWORD, PASSWORD])))).toBe(1);
    expect(err[0]).toMatch(/create-user/);
  });

  it('refuses extra arguments and never echoes them (they could be a password)', async () => {
    expect(await runCli(['create-user', PASSWORD], deps(fakePrompt([])))).toBe(2);
    expect(await runCli(['reset-password', '--password', PASSWORD], deps(fakePrompt([])))).toBe(2);
    expect([...out, ...err].join('\n')).not.toContain(PASSWORD);
    expect(opened).toBe(0);
  });

  it('create-agent-token prints a token once, stores only its hash and rotates it', async () => {
    expect(await runCli(['create-agent-token'], deps(fakePrompt([])))).toBe(0);
    const first = out[0]!;
    const tokens = new AgentTokenService(new SqliteAgentTokenStore(handle.db));
    expect(tokens.verify(first)).toBe(true);
    expect(JSON.stringify(handle.db.select().from(schema.agentTokens).all())).not.toContain(first);

    expect(await runCli(['create-agent-token'], deps(fakePrompt([])))).toBe(0);
    expect(tokens.verify(first)).toBe(false);
    expect(tokens.verify(out[1]!)).toBe(true);
    expect(handle.db.select().from(schema.agentTokens).all()).toHaveLength(1);
    expect(closed).toBe(2);
  });

  it('create-agent-token takes no arguments', async () => {
    expect(await runCli(['create-agent-token', 'x'], deps(fakePrompt([])))).toBe(2);
  });

  it('prints usage for an unknown command', async () => {
    expect(await runCli(['explode'], deps(fakePrompt([])))).toBe(2);
    expect(err[0]).toMatch(/Usage/);
  });

  it('never prints the password or its hash', async () => {
    await runCli(['create-user'], deps(fakePrompt([PASSWORD, PASSWORD])));
    await runCli(['reset-password'], deps(fakePrompt([PASSWORD, 'oops'])));
    const output = [...out, ...err].join('\n');
    expect(output).not.toContain(PASSWORD);
    expect(output).not.toContain('argon2id');
  });
});

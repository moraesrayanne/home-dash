import { stderr, stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig } from '../platform/config/index.js';
import { openAndMigrate } from '../platform/db/index.js';
import {
  AccountError,
  AccountService,
  AgentTokenService,
  Argon2Hasher,
  SqliteAccountStore,
  SqliteAgentTokenStore,
} from '../modules/auth/index.js';
import pkg from '../../package.json' with { type: 'json' };
import { runCli } from './command.js';
import { createPrompter } from './prompt.js';

/**
 * Entry point of the account CLI (composition root, like main.ts). Run inside the container:
 * `node apps/server/dist/cli/main.js create-user`. Both here (src/cli) and in the bundle
 * (dist/cli) the generated migrations are at ../../drizzle.
 */
const migrationsDir = fileURLToPath(new URL('../../drizzle', import.meta.url));

function openHandle() {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) throw new AccountError(err.message);
    throw err;
  }
  return openAndMigrate(config.dbPath, migrationsDir);
}

const code = await runCli(process.argv.slice(2), {
  version: pkg.version,
  prompt: createPrompter(stdin, stdout),
  out: (line) => stdout.write(`${line}\n`),
  err: (line) => stderr.write(`${line}\n`),
  openAccounts: () => {
    const handle = openHandle();
    return {
      service: new AccountService(new SqliteAccountStore(handle.db), new Argon2Hasher()),
      close: () => handle.close(),
    };
  },
  openAgentTokens: () => {
    const handle = openHandle();
    return {
      service: new AgentTokenService(new SqliteAgentTokenStore(handle.db)),
      close: () => handle.close(),
    };
  },
});
process.exit(code);

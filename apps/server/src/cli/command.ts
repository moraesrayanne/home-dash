import {
  AccountError,
  type AccountService,
  type AgentTokenService,
} from '../modules/auth/index.js';
import { PromptAborted, type Prompter } from './prompt.js';

export interface CliDeps {
  version: string;
  prompt: Prompter;
  out: (line: string) => void;
  err: (line: string) => void;
  /** Opens the database and returns the service. Called only by commands that need the account. */
  openAccounts: () => { service: AccountService; close: () => void };
  /** Opens the database and returns the agent token service. */
  openAgentTokens: () => { service: AgentTokenService; close: () => void };
}

export const USAGE = `Usage: cli <command>

Commands:
  create-user       Creates the account (asks for the password; it is never an argument)
  reset-password    Changes the password and ends every active session
  create-agent-token  Makes the PC agent token (shown once); running it again replaces the old one
  version           Prints the server version

The password comes from a hidden prompt or, when stdin is not a terminal, from its first line.`;

async function readNewPassword(deps: CliDeps): Promise<string | undefined> {
  const password = await deps.prompt.readSecret('New password: ');
  if (deps.prompt.interactive) {
    const again = await deps.prompt.readSecret('Repeat the password: ');
    if (again !== password) {
      deps.err('The passwords do not match.');
      return undefined;
    }
  }
  return password;
}

/** Runs one command and returns the process exit code. Never prints a password. */
export async function runCli(argv: readonly string[], deps: CliDeps): Promise<number> {
  const [command, ...rest] = argv;

  if (command === 'version' && rest.length === 0) {
    deps.out(deps.version);
    return 0;
  }
  if (command === 'create-agent-token' && rest.length === 0) {
    return runAgentTokenCommand(deps);
  }
  if (command === 'create-agent-token') {
    deps.err('This command takes no arguments.');
    return 2;
  }
  if ((command === 'create-user' || command === 'reset-password') && rest.length === 0) {
    return runAccountCommand(command, deps);
  }
  if (command !== undefined && (command === 'create-user' || command === 'reset-password')) {
    // Anything extra could be a password typed on the command line: refuse and do not echo it.
    deps.err('This command takes no arguments: the password is asked for separately.');
    return 2;
  }
  deps.err(USAGE);
  return command === undefined || command === 'help' || command === '--help' ? 0 : 2;
}

async function runAccountCommand(
  command: 'create-user' | 'reset-password',
  deps: CliDeps,
): Promise<number> {
  try {
    const password = await readNewPassword(deps);
    if (password === undefined) return 1;
    const accounts = deps.openAccounts();
    try {
      if (command === 'create-user') {
        await accounts.service.createAccount(password);
        deps.out('Account created.');
      } else {
        const { sessionsClosed } = await accounts.service.resetPassword(password);
        deps.out(`Password changed. Sessions closed: ${sessionsClosed}.`);
      }
    } finally {
      accounts.close();
    }
    return 0;
  } catch (err) {
    if (err instanceof AccountError) deps.err(err.message);
    else if (err instanceof PromptAborted) deps.err(err.message);
    else deps.err(`Failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    return 1;
  }
}

async function runAgentTokenCommand(deps: CliDeps): Promise<number> {
  try {
    const tokens = deps.openAgentTokens();
    try {
      const token = tokens.service.create();
      deps.err('New agent token (shown once; any previous token stops working):');
      deps.out(token);
    } finally {
      tokens.close();
    }
    return 0;
  } catch (err) {
    deps.err(`Failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    return 1;
  }
}

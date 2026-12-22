import type { Readable, Writable } from 'node:stream';

/** Reads a secret without ever putting it in argv, in the environment or on screen. */
export interface Prompter {
  /** True when a person types (TTY): the command then asks for the password twice. */
  readonly interactive: boolean;
  readSecret(label: string): Promise<string>;
}

export class PromptAborted extends Error {
  constructor() {
    super('Cancelled.');
    this.name = 'PromptAborted';
  }
}

type TtyInput = Readable & { isTTY?: boolean; setRawMode?: (mode: boolean) => unknown };

/**
 * On a terminal: hidden prompt (raw mode, nothing is echoed).
 * Piped input (e.g. a password manager or `ssh host cmd < file`): the first line of stdin.
 */
export function createPrompter(stdin: TtyInput, stdout: Writable): Prompter {
  const interactive = stdin.isTTY === true && typeof stdin.setRawMode === 'function';
  return {
    interactive,
    readSecret: (label) => (interactive ? readHidden(stdin, stdout, label) : readLine(stdin)),
  };
}

async function readLine(stdin: Readable): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) chunks.push(Buffer.from(chunk as Buffer));
  const text = Buffer.concat(chunks).toString('utf8');
  const newline = text.search(/\r?\n/);
  return newline === -1 ? text : text.slice(0, newline);
}

function readHidden(stdin: TtyInput, stdout: Writable, label: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let value = '';
    stdout.write(label);
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const finish = (done: () => void): void => {
      stdin.off('data', onData);
      stdin.setRawMode?.(false);
      stdin.pause();
      stdout.write('\n');
      done();
    };

    const onData = (chunk: string): void => {
      // A paste arrives as one chunk, so walk it character by character.
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return finish(() => resolve(value));
        if (ch === '\u0003' || ch === '\u0004') return finish(() => reject(new PromptAborted()));
        if (ch === '\u007f' || ch === '\b') value = [...value].slice(0, -1).join('');
        else if (ch >= ' ') value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

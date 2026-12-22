import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import type { PasswordHasher } from '../ports.js';

/**
 * argon2id through `node:crypto` (Node 24.7+): no native dependency to build or ship.
 * Defaults follow the OWASP Password Storage Cheat Sheet (19 MiB, 2 passes, 1 lane).
 */
export interface Argon2Params {
  /** Memory in KiB. */
  memory: number;
  passes: number;
  parallelism: number;
}

export const DEFAULT_ARGON2_PARAMS: Argon2Params = { memory: 19456, passes: 2, parallelism: 1 };

const SALT_BYTES = 16;
const TAG_BYTES = 32;
const VERSION = 19; // 0x13, the only version OpenSSL implements
/** A stored hash is trusted data, but cap it anyway so a corrupted row cannot ask for gigabytes. */
const MAX_MEMORY = 262144; // 256 MiB
const MAX_PASSES = 10;
const MAX_PARALLELISM = 8;

const run = (message: string, nonce: Buffer, p: Argon2Params, tagLength: number) =>
  new Promise<Buffer>((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message,
        nonce,
        memory: p.memory,
        passes: p.passes,
        parallelism: p.parallelism,
        tagLength,
      },
      (err, key) => (err ? reject(err) : resolve(key)),
    );
  });

const PHC = /^\$argon2id\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

interface Parsed {
  params: Argon2Params;
  salt: Buffer;
  tag: Buffer;
}

function parse(encoded: string): Parsed | undefined {
  const m = PHC.exec(encoded);
  if (!m) return undefined;
  const [, version, memory, passes, parallelism, salt, tag] = m;
  const params = {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  };
  if (Number(version) !== VERSION) return undefined;
  if (
    params.parallelism < 1 ||
    params.parallelism > MAX_PARALLELISM ||
    params.passes < 1 ||
    params.passes > MAX_PASSES ||
    params.memory < 8 * params.parallelism ||
    params.memory > MAX_MEMORY
  ) {
    return undefined;
  }
  const saltBuf = Buffer.from(salt!, 'base64');
  const tagBuf = Buffer.from(tag!, 'base64');
  if (saltBuf.length < 8 || tagBuf.length < 4) return undefined;
  return { params, salt: saltBuf, tag: tagBuf };
}

const b64 = (buf: Buffer): string => buf.toString('base64').replace(/=+$/, '');

export class Argon2Hasher implements PasswordHasher {
  constructor(private readonly params: Argon2Params = DEFAULT_ARGON2_PARAMS) {}

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const tag = await run(password, salt, this.params, TAG_BYTES);
    const { memory, passes, parallelism } = this.params;
    return `$argon2id$v=${VERSION}$m=${memory},t=${passes},p=${parallelism}$${b64(salt)}$${b64(tag)}`;
  }

  async verify(password: string, encoded: string): Promise<boolean> {
    const parsed = parse(encoded);
    if (!parsed) return false;
    const tag = await run(password, parsed.salt, parsed.params, parsed.tag.length);
    return tag.length === parsed.tag.length && timingSafeEqual(tag, parsed.tag);
  }
}

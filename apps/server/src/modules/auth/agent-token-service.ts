import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Where the agent token hash lives. Implementations only ever see the hash. */
export interface AgentTokenStore {
  /** Stores the hash, replacing the previous one (rotation). */
  replace(tokenHash: string, createdAt: number): void;
  get(): { tokenHash: string; createdAt: number } | undefined;
}

const MAX_TOKEN_LENGTH = 128;

const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();

/**
 * The token the PC agent sends in `Authorization: Bearer <token>`. Only the SHA-256 is stored
 * (the token has 256 random bits, so a fast hash is enough) and the comparison is constant
 * time. Creating a token replaces the old one, which stops working at once.
 */
export class AgentTokenService {
  private readonly now: () => number;

  constructor(
    private readonly store: AgentTokenStore,
    options: { now?: () => number } = {},
  ) {
    this.now = options.now ?? Date.now;
  }

  /** Makes a new token and returns it. It is shown once: only its hash is kept. */
  create(): string {
    const token = randomBytes(32).toString('base64url');
    this.store.replace(hashToken(token).toString('hex'), this.now());
    return token;
  }

  /** True only for the current token. Unknown, rotated or malformed tokens are refused. */
  verify(token: string | undefined): boolean {
    if (token === undefined || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return false;
    const stored = this.store.get();
    if (!stored) return false;
    const expected = Buffer.from(stored.tokenHash, 'hex');
    const given = hashToken(token);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }
}

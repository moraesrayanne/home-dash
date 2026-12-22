/**
 * Authenticated encryption of small secrets (OAuth tokens, API keys).
 * `context` is bound to the ciphertext (additional authenticated data): decrypting with a
 * different context fails, so a value copied to another row or field is rejected.
 */
export interface SecretCipher {
  /** Returns a self-contained text token (version, IV, tag and ciphertext). */
  encrypt(plaintext: string, context?: string): string;
  /** Throws DecryptionError if the token was altered, the key is wrong or the context differs. */
  decrypt(token: string, context?: string): string;
}

/** Never carries the secret or the token: only says that decryption was not possible. */
export class DecryptionError extends Error {
  constructor(message = 'Could not decrypt the secret: wrong key, altered data or wrong context.') {
    super(message);
    this.name = 'DecryptionError';
  }
}

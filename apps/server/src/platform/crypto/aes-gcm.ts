import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { DecryptionError, type SecretCipher } from './ports.js';

const VERSION = 'v1';
const KEY_BYTES = 32;
const IV_BYTES = 12; // the size recommended for GCM
const TAG_BYTES = 16;

/**
 * AES-256-GCM with a fresh random IV on every call.
 * Token format: `v1.<iv>.<tag>.<ciphertext>`, each part base64url.
 */
export function createAesGcmCipher(key: Buffer): SecretCipher {
  if (key.length !== KEY_BYTES) {
    throw new Error(`The encryption key must have ${KEY_BYTES} bytes.`);
  }
  // Own copy: later changes to the caller's buffer must not change the key.
  const secretKey = Buffer.from(key);

  return {
    encrypt(plaintext, context = '') {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', secretKey, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(Buffer.from(context, 'utf8'));
      const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      return [VERSION, iv, cipher.getAuthTag(), data]
        .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
        .join('.');
    },

    decrypt(token, context = '') {
      const parts = token.split('.');
      if (parts.length !== 4 || parts[0] !== VERSION) throw new DecryptionError();
      const [iv, tag, data] = parts.slice(1).map((p) => Buffer.from(p!, 'base64url'));
      if (iv!.length !== IV_BYTES || tag!.length !== TAG_BYTES) throw new DecryptionError();
      try {
        const decipher = createDecipheriv('aes-256-gcm', secretKey, iv!, {
          authTagLength: TAG_BYTES,
        });
        decipher.setAAD(Buffer.from(context, 'utf8'));
        decipher.setAuthTag(tag!);
        return Buffer.concat([decipher.update(data!), decipher.final()]).toString('utf8');
      } catch {
        throw new DecryptionError();
      }
    },
  };
}

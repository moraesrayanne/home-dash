import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createAesGcmCipher } from './aes-gcm.js';
import { DecryptionError } from './ports.js';

const key = () => randomBytes(32);
const SECRET = 'synthetic-token-123';

describe('AES-256-GCM cipher', () => {
  it('round-trips, including empty and non-ASCII text', () => {
    const cipher = createAesGcmCipher(key());
    for (const text of [SECRET, '', 'ação — 日本語']) {
      expect(cipher.decrypt(cipher.encrypt(text))).toBe(text);
    }
  });

  it('does not show the plaintext in the token', () => {
    const token = createAesGcmCipher(key()).encrypt(SECRET);
    expect(token).not.toContain(SECRET);
    expect(Buffer.from(token.split('.')[3]!, 'base64url').toString()).not.toContain(SECRET);
  });

  it('uses a new IV on every encryption', () => {
    const cipher = createAesGcmCipher(key());
    const ivs = new Set(Array.from({ length: 50 }, () => cipher.encrypt(SECRET).split('.')[1]));
    expect(ivs.size).toBe(50);
    expect(cipher.encrypt(SECRET)).not.toBe(cipher.encrypt(SECRET));
  });

  it('detects tampering in the IV, tag and ciphertext', () => {
    const cipher = createAesGcmCipher(key());
    const parts = cipher.encrypt(SECRET).split('.');
    for (const i of [1, 2, 3]) {
      const bytes = Buffer.from(parts[i]!, 'base64url');
      bytes[0] = bytes[0]! ^ 1;
      const changed = [...parts];
      changed[i] = bytes.toString('base64url');
      expect(() => cipher.decrypt(changed.join('.'))).toThrow(DecryptionError);
    }
  });

  it('rejects malformed tokens', () => {
    const cipher = createAesGcmCipher(key());
    for (const bad of ['', 'abc', 'v2.a.b.c', 'v1.a.b', `${cipher.encrypt(SECRET)}.x`]) {
      expect(() => cipher.decrypt(bad)).toThrow(DecryptionError);
    }
  });

  it('fails with the wrong key', () => {
    const token = createAesGcmCipher(key()).encrypt(SECRET);
    expect(() => createAesGcmCipher(key()).decrypt(token)).toThrow(DecryptionError);
  });

  it('fails with a different context', () => {
    const cipher = createAesGcmCipher(key());
    const token = cipher.encrypt(SECRET, 'a');
    expect(cipher.decrypt(token, 'a')).toBe(SECRET);
    expect(() => cipher.decrypt(token, 'b')).toThrow(DecryptionError);
  });

  it('rejects a key that is not 32 bytes and ignores later changes to the key buffer', () => {
    expect(() => createAesGcmCipher(Buffer.alloc(16))).toThrow(/32 bytes/);
    const k = key();
    const cipher = createAesGcmCipher(k);
    const token = cipher.encrypt(SECRET);
    k.fill(0);
    expect(cipher.decrypt(token)).toBe(SECRET);
  });

  it('does not put the secret or the token in the error', () => {
    const token = createAesGcmCipher(key()).encrypt(SECRET);
    try {
      createAesGcmCipher(key()).decrypt(token);
      throw new Error('expected failure');
    } catch (err) {
      const text = `${(err as Error).message}${(err as Error).stack}`;
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain(token);
    }
  });
});

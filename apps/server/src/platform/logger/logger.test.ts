import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { REDACTED_KEYS, createCapturedLogger, createLogger } from './logger.js';

const SECRET = 'synthetic-secret-value-123';

describe('redaction', () => {
  it.each(REDACTED_KEYS)('hides %s at the top level', (key) => {
    const { logger, lines } = createCapturedLogger();
    logger.info({ [key]: SECRET, keep: 'visible' }, 'event');
    const [line] = lines();
    expect(line).not.toContain(SECRET);
    expect(JSON.parse(line ?? '{}')).toMatchObject({ [key]: '[Redacted]', keep: 'visible' });
  });

  it.each(REDACTED_KEYS)('hides %s one level deep', (key) => {
    const { logger, lines } = createCapturedLogger();
    logger.info({ account: { [key]: SECRET, id: 7 } }, 'event');
    const [line] = lines();
    expect(line).not.toContain(SECRET);
    expect(JSON.parse(line ?? '{}')).toMatchObject({ account: { [key]: '[Redacted]', id: 7 } });
  });

  it('shows refresh_token as [Redacted] (acceptance criterion)', () => {
    const { logger, records } = createCapturedLogger();
    logger.info({ refresh_token: SECRET });
    expect(records()[0]).toMatchObject({ refresh_token: '[Redacted]' });
  });

  it('never prints a synthetic encryption key', () => {
    const key = Buffer.alloc(32, 9).toString('base64');
    const { logger, lines } = createCapturedLogger();
    logger.info({ config: { encryptionKey: key, port: 3000 } }, 'started');
    expect(lines().join('')).not.toContain(key);
  });
});

describe('createCapturedLogger', () => {
  it('respects the level', () => {
    const { logger, records } = createCapturedLogger('warn');
    logger.info('hidden');
    logger.warn('shown');
    expect(records().map((r) => r['msg'])).toEqual(['shown']);
  });
});

describe('createLogger', () => {
  it('uses the configured level', () => {
    expect(createLogger({ level: 'debug' }).level).toBe('debug');
  });
});

describe('request logging', () => {
  it('logs only method, path and status', async () => {
    const { logger, records } = createCapturedLogger();
    const app = Fastify({ loggerInstance: logger });
    app.post('/api/ping', () => ({ ok: true }));
    await app.inject({
      method: 'POST',
      url: '/api/ping?token=query-secret',
      headers: { authorization: 'Bearer header-secret', cookie: 'sid=cookie-secret' },
      payload: { password: 'body-secret' },
    });
    await app.close();

    const output = JSON.stringify(records());
    for (const leaked of ['query-secret', 'header-secret', 'cookie-secret', 'body-secret']) {
      expect(output).not.toContain(leaked);
    }
    const incoming = records().find((r) => r['req'] !== undefined);
    expect(incoming?.['req']).toEqual({ method: 'POST', path: '/api/ping' });
    const done = records().find((r) => r['res'] !== undefined);
    expect(done?.['res']).toEqual({ statusCode: 200 });
  });
});

import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, redactConfig } from './config.js';

const KEY = Buffer.alloc(32, 7).toString('base64');
const prod = { NODE_ENV: 'production', HD_ENCRYPTION_KEY: KEY };

const problemsOf = (env: Record<string, string>): readonly string[] => {
  try {
    loadConfig(env);
  } catch (err) {
    if (err instanceof ConfigError) return err.problems;
    throw err;
  }
  throw new Error('expected loadConfig to throw');
};

describe('loadConfig', () => {
  it('applies defaults in dev without any variable', () => {
    expect(loadConfig({})).toEqual({
      mode: 'sim',
      host: '127.0.0.1',
      port: 3000,
      dataDir: './data',
      dbPath: expect.stringMatching(/home-dash\.db$/),
      encryptionKey: undefined,
      timezone: 'America/Sao_Paulo',
      logLevel: 'info',
      sessionDays: 30,
      trustProxy: false,
      agentNetworks: ['100.64.0.0/10', 'fd7a:115c:a1e0::/48', '127.0.0.0/8', '::1/128'],
      nominatimUrl: 'https://nominatim.openstreetmap.org/reverse',
    });
  });

  it('reads explicit values', () => {
    const config = loadConfig({
      ...prod,
      HD_PORT: '8080',
      HD_HOST: '0.0.0.0',
      HD_DB_PATH: '/data/x.db',
      HD_TIMEZONE: 'UTC',
      HD_LOG_LEVEL: 'debug',
    });
    expect(config).toMatchObject({
      mode: 'real',
      port: 8080,
      host: '0.0.0.0',
      dbPath: '/data/x.db',
      timezone: 'UTC',
      logLevel: 'debug',
    });
    expect(config.encryptionKey).toHaveLength(32);
  });

  it('treats an empty variable as not set', () => {
    expect(loadConfig({ HD_PORT: '', HD_LOG_LEVEL: '' })).toMatchObject({
      port: 3000,
      logLevel: 'info',
    });
  });

  it('puts the database inside the data dir by default', () => {
    expect(loadConfig({ HD_DATA_DIR: '/data' }).dbPath).toMatch(/[\\/]data[\\/]home-dash\.db$/);
  });

  it('requires the encryption key in production and names the variable', () => {
    expect(problemsOf({ NODE_ENV: 'production' })).toEqual([
      expect.stringContaining('HD_ENCRYPTION_KEY'),
    ]);
  });

  it('requires the key when HD_ENV=real even outside production', () => {
    expect(problemsOf({ HD_ENV: 'real' })[0]).toContain('HD_ENCRYPTION_KEY');
  });

  it('lets HD_ENV=sim run without a key even in production', () => {
    expect(loadConfig({ NODE_ENV: 'production', HD_ENV: 'sim' }).mode).toBe('sim');
  });

  it.each([
    ['HD_PORT', 'abc'],
    ['HD_PORT', '0'],
    ['HD_PORT', '70000'],
    ['HD_PORT', '80.5'],
    ['HD_TIMEZONE', 'Mars/Olympus'],
    ['HD_LOG_LEVEL', 'loud'],
    ['HD_ENV', 'staging'],
    ['HD_ENCRYPTION_KEY', 'short'],
    ['HD_SESSION_DAYS', '0'],
    ['HD_SESSION_DAYS', '400'],
    ['HD_TRUST_PROXY', 'yes'],
    ['HD_AGENT_NETWORKS', 'not-a-network'],
    ['HD_AGENT_NETWORKS', '100.64.0.0/99'],
    ['HD_NOMINATIM_URL', 'http://names.example.com/reverse'],
    ['HD_NOMINATIM_URL', 'no'],
  ])('rejects invalid %s=%s naming the variable', (name, value) => {
    const problems = problemsOf({ ...prod, [name]: value });
    expect(problems.some((p) => p.startsWith(`${name}:`))).toBe(true);
  });

  it('reads the session length and the proxy trust', () => {
    expect(loadConfig({ HD_SESSION_DAYS: '7', HD_TRUST_PROXY: 'true' })).toMatchObject({
      sessionDays: 7,
      trustProxy: true,
    });
  });

  it('changes the source of the city name, or turns it off', () => {
    const url = 'https://names.example.com/reverse';
    expect(loadConfig({ HD_NOMINATIM_URL: url }).nominatimUrl).toBe(url);
    expect(loadConfig({ HD_NOMINATIM_URL: 'off' }).nominatimUrl).toBeUndefined();
  });

  it('limits the agent to Tailscale in production and accepts a custom list', () => {
    expect(loadConfig(prod).agentNetworks).toEqual(['100.64.0.0/10', 'fd7a:115c:a1e0::/48']);
    expect(
      loadConfig({ ...prod, HD_AGENT_NETWORKS: '10.0.0.0/8, 192.168.1.5/32' }).agentNetworks,
    ).toEqual(['10.0.0.0/8', '192.168.1.5/32']);
  });

  describe('google', () => {
    const google = { HD_GOOGLE_CLIENT_ID: 'id', HD_GOOGLE_CLIENT_SECRET: 'hidden-value' };

    it('is optional, and uses the address of yarn dev by default', () => {
      expect(loadConfig(prod).google).toBeUndefined();
      expect(loadConfig({ ...google, HD_ENCRYPTION_KEY: KEY }).google).toEqual({
        clientId: 'id',
        clientSecret: 'hidden-value',
        publicUrl: 'http://localhost:5173',
      });
    });

    it('needs both values, the encryption key and, in production, the public address', () => {
      expect(problemsOf({ HD_GOOGLE_CLIENT_ID: 'id' })).toEqual([
        expect.stringMatching(/^HD_GOOGLE_CLIENT_SECRET:/),
        expect.stringMatching(/^HD_ENCRYPTION_KEY:/),
      ]);
      expect(problemsOf({ ...prod, ...google })).toEqual([
        expect.stringMatching(/^HD_PUBLIC_URL:/),
      ]);
      const config = loadConfig({
        ...prod,
        ...google,
        HD_PUBLIC_URL: 'https://panel.example.com/',
      });
      expect(config.google?.publicUrl).toBe('https://panel.example.com');
      expect(JSON.stringify(redactConfig(config))).not.toContain('hidden-value');
    });

    it.each(['panel.example.com', 'http://panel.example.com', 'https://panel.example.com/x'])(
      'rejects the address %s',
      (value) => {
        expect(problemsOf({ HD_PUBLIC_URL: value })[0]).toMatch(/^HD_PUBLIC_URL:/);
      },
    );
  });

  it('reports every problem at once', () => {
    expect(problemsOf({ HD_PORT: 'x', HD_LOG_LEVEL: 'y' })).toHaveLength(2);
  });

  it('never leaks the received value in the error message', () => {
    const secret = 'super-secret-not-a-key';
    try {
      loadConfig({ NODE_ENV: 'production', HD_ENCRYPTION_KEY: secret });
      throw new Error('expected loadConfig to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as Error).message).toContain('HD_ENCRYPTION_KEY');
      expect((err as Error).message).not.toContain(secret);
    }
  });
});

describe('redactConfig', () => {
  it('hides the encryption key', () => {
    const redacted = redactConfig(loadConfig(prod));
    expect(redacted['encryptionKey']).toBe('[redacted]');
    expect(JSON.stringify(redacted)).not.toContain(KEY);
  });
});

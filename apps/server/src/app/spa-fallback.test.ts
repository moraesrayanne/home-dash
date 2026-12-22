import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withTestApp } from '../test/app.js';

const INDEX = '<!doctype html><html><body><div id="root">synthetic</div></body></html>';
const ASSET = 'console.log("synthetic");';

let webDir: string;

beforeAll(() => {
  webDir = mkdtempSync(join(tmpdir(), 'hd-web-'));
  mkdirSync(join(webDir, 'assets'));
  writeFileSync(join(webDir, 'index.html'), INDEX);
  writeFileSync(join(webDir, 'assets', 'app-abc123.js'), ASSET);
});

afterAll(() => rmSync(webDir, { recursive: true, force: true }));

describe('web serving with client-side routes', () => {
  it.each(['/', '/agenda', '/casa', '/pc', '/fotos', '/agenda/2026-12-22?x=1'])(
    'serves index.html for the route %s',
    (url) =>
      withTestApp(
        async (app) => {
          const res = await app.inject({ method: 'GET', url });
          expect(res.statusCode).toBe(200);
          expect(res.headers['content-type']).toContain('text/html');
          expect(res.headers['cache-control']).toBe('no-cache');
          expect(res.body).toBe(INDEX);
        },
        { webDir },
      ),
  );

  it('answers HEAD on a route with 200', () =>
    withTestApp(
      async (app) => {
        const res = await app.inject({ method: 'HEAD', url: '/agenda' });
        expect(res.statusCode).toBe(200);
        expect(res.headers['cache-control']).toBe('no-cache');
      },
      { webDir },
    ));

  it('keeps an unknown /api path as a JSON 404', () =>
    withTestApp(
      async (app) => {
        const res = await app.inject({ method: 'GET', url: '/api/desconhecido' });
        expect(res.statusCode).toBe(404);
        expect(res.headers['content-type']).toContain('application/json');
        expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
      },
      { webDir },
    ));

  it('keeps a missing asset as 404', () =>
    withTestApp(
      async (app) => {
        const res = await app.inject({ method: 'GET', url: '/assets/x.js' });
        expect(res.statusCode).toBe(404);
        expect(res.body).not.toContain('synthetic');
      },
      { webDir },
    ));

  it('does not turn a POST on a route into the page', () =>
    withTestApp(
      async (app) => {
        const res = await app.inject({ method: 'POST', url: '/agenda' });
        expect(res.statusCode).toBe(404);
      },
      { webDir },
    ));

  it('serves an existing hashed asset with a long immutable cache', () =>
    withTestApp(
      async (app) => {
        const res = await app.inject({ method: 'GET', url: '/assets/app-abc123.js' });
        expect(res.statusCode).toBe(200);
        expect(res.body).toBe(ASSET);
        expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      },
      { webDir },
    ));

  it('has no fallback when the web directory does not exist', () =>
    withTestApp(
      async (app) => {
        const res = await app.inject({ method: 'GET', url: '/agenda' });
        expect(res.statusCode).toBe(404);
      },
      { webDir: join(webDir, 'missing') },
    ));
});

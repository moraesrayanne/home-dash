// @vitest-environment node
import { createServer as createHttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { http, passthrough } from 'msw';
import { createServer, type ProxyOptions } from 'vite';
import { expect, it } from 'vitest';
import config from '../vite.config.ts';
import { server as mockServer } from './test/server.ts';

// The server refuses a write whose `Origin` is not its own host (CSRF), so the proxy of `yarn dev`
// must deliver the `Host` the browser asked for. Runs the real proxy against a server that echoes it.
it('the dev proxy keeps the Host of the browser, so the login is not refused', async () => {
  mockServer.use(http.all('http://127.0.0.1:*', () => passthrough()));
  const echo = createHttpServer((request, response) => response.end(request.headers.host));
  await new Promise<void>((resolve) => echo.listen(0, '127.0.0.1', resolve));
  const target = `http://127.0.0.1:${(echo.address() as AddressInfo).port}`;

  const configured = config.server?.proxy?.['/api'];
  const api: string | ProxyOptions =
    typeof configured === 'string' ? target : { ...configured, target };
  const dev = await createServer({
    configFile: false,
    logLevel: 'silent',
    optimizeDeps: { noDiscovery: true },
    server: { host: '127.0.0.1', port: 0, ws: false, proxy: { '/api': api } },
  });
  try {
    await dev.listen();
    const { port } = dev.httpServer?.address() as AddressInfo;
    const answer = await fetch(`http://127.0.0.1:${port}/api/auth/login`, { method: 'POST' });
    expect(await answer.text()).toBe(`127.0.0.1:${port}`);
  } finally {
    await dev.close();
    echo.close();
  }
});

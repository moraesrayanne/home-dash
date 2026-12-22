import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import pkg from '../package.json' with { type: 'json' };

const port = Number(process.env['HD_PORT'] ?? 3000);
const host = process.env['HD_HOST'] ?? '127.0.0.1';
// Both in dev (src/) and in the bundle (dist/) the web build is at ../../web/dist.
const webDir = fileURLToPath(new URL('../../web/dist', import.meta.url));

const app = await buildApp({ version: pkg.version, webDir });
await app.listen({ port, host });
console.log(`@hd/server ${pkg.version} listening on http://${host}:${port}`);

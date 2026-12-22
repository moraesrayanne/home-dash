import { fileURLToPath } from 'node:url';
import { buildApp, installGracefulShutdown } from './app/index.js';
import { ConfigError, loadConfig } from './platform/config/index.js';
import { createLogger } from './platform/logger/index.js';
import pkg from '../package.json' with { type: 'json' };

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(err.message);
    process.exit(1);
  }
  throw err;
}

// Both in dev (src/) and in the bundle (dist/) the web build is at ../../web/dist.
const webDir = fileURLToPath(new URL('../../web/dist', import.meta.url));

const app = await buildApp({
  version: pkg.version,
  webDir,
  logger: createLogger({ level: config.logLevel }),
});
installGracefulShutdown(app);
await app.listen({ port: config.port, host: config.host });
console.log(`@hd/server ${pkg.version} listening on http://${config.host}:${config.port}`);

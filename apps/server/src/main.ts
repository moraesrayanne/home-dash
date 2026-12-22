import { fileURLToPath } from 'node:url';
import { buildApp, installGracefulShutdown } from './app/index.js';
import { ConfigError, loadConfig } from './platform/config/index.js';
import { openAndMigrate } from './platform/db/index.js';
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

// Both in dev (src/) and in the bundle (dist/) the web build is at ../../web/dist
// and the generated SQL migrations are at ../drizzle.
const webDir = fileURLToPath(new URL('../../web/dist', import.meta.url));
const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url));

// Open and migrate before the port opens. An unknown migration (a rollback) or any other
// failure stops the server here, leaving the database untouched.
let database;
try {
  database = openAndMigrate(config.dbPath, migrationsDir);
} catch (err) {
  console.error(`Database not ready: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const app = await buildApp({
  version: pkg.version,
  webDir,
  logger: createLogger({ level: config.logLevel }),
});
app.addHook('onClose', () => {
  database.close();
});
installGracefulShutdown(app);
await app.listen({ port: config.port, host: config.host });
console.log(`@hd/server ${pkg.version} listening on http://${config.host}:${config.port}`);

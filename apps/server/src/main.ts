import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp, installGracefulShutdown } from './app/index.js';
import {
  AccountService,
  AgentTokenService,
  Argon2Hasher,
  createAuth,
  createWsGuards,
  SessionService,
  SqliteAccountStore,
  SqliteAgentTokenStore,
  SqliteSessionStore,
} from './modules/auth/index.js';
import {
  CALENDAR_KEY,
  calendarIntegration,
  FakeCalendarProvider,
  GoogleCalendarProvider,
} from './modules/calendar/index.js';
import {
  followGoogleAccount,
  GoogleApi,
  GoogleConnection,
  GoogleOAuthClient,
  googleModule,
} from './modules/google/index.js';
import { PhotoService, photosModule, PhotoStore } from './modules/photos/index.js';
import { SettingsService, settingsModule } from './modules/settings/index.js';
import {
  FakeTaskProvider,
  GoogleTasksProvider,
  TASKS_KEY,
  TaskService,
} from './modules/tasks/index.js';
import {
  FakePlaceNameProvider,
  FakeWeatherProvider,
  NominatimProvider,
  OpenMeteoProvider,
  PlaceNames,
  weatherModule,
  WeatherService,
} from './modules/weather/index.js';
import { createCacheStore, noCache } from './platform/cache/index.js';
import { ConfigError, loadConfig } from './platform/config/index.js';
import { createAesGcmCipher } from './platform/crypto/index.js';
import { createCredentialStore, openAndMigrate } from './platform/db/index.js';
import { createLogger } from './platform/logger/index.js';
import { IntegrationRunner, type IntegrationSpec } from './platform/scheduler/index.js';
import { WsHub } from './platform/ws-hub/index.js';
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

const logger = createLogger({ level: config.logLevel });

// Settings are read from the database on every use; a change is pushed to the tablets.
const settings = new SettingsService(database.db, {
  onChange: (current) => {
    hub.broadcast('settings.updated', current);
    tasks.onListChosen(current.tasks.listId);
  },
});

/** Integrations that read the Google account. */
const googleKeys = [CALENDAR_KEY, TASKS_KEY];
const google = new GoogleConnection({
  setup:
    config.google && config.encryptionKey
      ? {
          client: new GoogleOAuthClient(config.google),
          credentials: createCredentialStore(database.db, createAesGcmCipher(config.encryptionKey)),
        }
      : undefined,
  logger,
  onChange: (status) => {
    hub.broadcast('connections.updated', { google: { status } });
    followGoogleAccount(runner, googleKeys, status);
  },
});

// Not an integration of the runner: each device asks for the weather of its own place.
const simulated = config.mode === 'sim';
const placeNameProvider = simulated
  ? new FakePlaceNameProvider()
  : config.nominatimUrl === undefined
    ? undefined
    : new NominatimProvider({ url: config.nominatimUrl });
const weather = new WeatherService({
  provider: simulated
    ? new FakeWeatherProvider()
    : new OpenMeteoProvider({
        onUnknownCode: (code) => logger.warn({ key: 'weather', code }, 'unknown weather code'),
      }),
  simulated,
  placeNames: placeNameProvider && new PlaceNames({ provider: placeNameProvider, logger }),
  intervalMs: () => settings.get().intervals.weatherSeconds * 1000,
  logger,
});
const googleApi = new GoogleApi(google);
const tasks: TaskService = new TaskService({
  provider: simulated
    ? new FakeTaskProvider()
    : new GoogleTasksProvider(googleApi, {
        listId: () => settings.get().tasks.listId,
        logger,
      }),
  intervalMs: () => settings.get().intervals.tasksSeconds * 1000,
  listId: settings.get().tasks.listId,
  runner: () => runner,
  notify: (client, notice) => void hub.notify(client, notice),
  logger,
});
// The module epics add their integrations to this list.
const integrations: IntegrationSpec[] = [
  calendarIntegration({
    provider: simulated
      ? new FakeCalendarProvider()
      : new GoogleCalendarProvider(googleApi, logger),
    intervalMs: () => settings.get().intervals.calendarSeconds * 1000,
    logger,
  }),
  tasks.integration(),
];
// The hub asks the runner for the snapshot (served from the cache after a restart) and tells it
// which screen a tablet opened.
const hub: WsHub = new WsHub({
  logger,
  snapshot: async () => ({
    ...(await runner.snapshot()),
    settings: settings.get(),
    connections: { google: { status: google.status() } },
  }),
  onViewChanged: (_client, view) => runner.onViewChanged(view),
  onMessage: (client, message) => {
    if (message.type === 'task.toggle') tasks.toggle(client, message.payload);
    else if (message.type === 'task.add') tasks.add(client, message.payload);
  },
});
const runner: IntegrationRunner = new IntegrationRunner({
  integrations,
  // Invented data must not be there when the same database is opened in the real mode.
  cache: simulated ? noCache : createCacheStore(database.db),
  hub,
  logger,
});

const sessions = new SessionService(new SqliteSessionStore(database.db), {
  idleDays: config.sessionDays,
});
const auth = createAuth({
  accounts: new AccountService(new SqliteAccountStore(database.db), new Argon2Hasher()),
  sessions,
  // Production is always behind Caddy over HTTPS; elsewhere follow the request.
  secureCookie: config.mode === 'real' ? true : 'auto',
});

const wsAuth = createWsGuards({
  sessions,
  agentTokens: new AgentTokenService(new SqliteAgentTokenStore(database.db)),
  agentNetworks: config.agentNetworks,
});

// Finishes or undoes what a crash interrupted, before any request arrives.
const photos = new PhotoService(new PhotoStore(database.db, join(config.dataDir, 'photos')));

const app = await buildApp({
  version: pkg.version,
  webDir,
  logger,
  hub,
  wsAuth,
  trustProxy: config.trustProxy,
  modules: [
    auth.module,
    settingsModule(settings, auth.requireSession),
    weatherModule(weather, auth.requireSession),
    photosModule(photos, auth.requireSession),
    googleModule(google, {
      requireSession: auth.requireSession,
      isSessionActive: (id) => sessions.isActive(id),
    }),
  ],
});
app.addHook('onClose', async () => {
  // Stop the polling first so nothing writes to the database while it closes.
  await runner.stop();
  database.close();
});
installGracefulShutdown(app);
await app.listen({ port: config.port, host: config.host });
runner.start();
// Finds out right away about an access that was revoked while the server was off.
void google.check();
console.log(`@hd/server ${pkg.version} listening on http://${config.host}:${config.port}`);

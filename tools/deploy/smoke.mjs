// Proves the production stack for real: builds nothing, starts deploy/compose.yaml and checks it
// from the outside. Run by the `docker` job of the CI, with only Docker and Node (no packages).
//
//   node tools/deploy/smoke.mjs   (needs ports 80 and 443 free and no deploy/.env)
//
// Every secret is made here and thrown away. The volumes are deleted at the end.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { checkInBrowser } from './browser.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const deploy = join(root, 'deploy');
const envFile = join(deploy, '.env');
const image = 'home-dash-server:local';
const network = 'web-proxy';
const front = 'home-dash-smoke-front';
const work = mkdtempSync(join(tmpdir(), 'home-dash-smoke-'));

const password = randomBytes(18).toString('base64url');
const newPassword = randomBytes(18).toString('base64url');
const encryptionKey = randomBytes(32).toString('base64');

const report = [];
const note = (name, value) => report.push([name, String(value)]);
const passed = [];
async function check(name, run) {
  const started = Date.now();
  try {
    await run();
  } catch (err) {
    throw new Error(`FAILED: ${name}`, { cause: err });
  }
  passed.push(name);
  console.log(`ok  ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
}
function expect(actual, wanted, what) {
  if (actual !== wanted) throw new Error(`${what}: expected ${wanted}, got ${actual}`);
}

const command = (file, args, options = {}) =>
  execFileSync(file, args, { cwd: deploy, maxBuffer: 64 * 1024 * 1024, ...options });
const docker = (...args) => command('docker', args).toString().trim();
const compose = (...args) => docker('compose', ...args);
const inServer = (...args) => compose('exec', '-T', 'server', ...args);
const nodeInServer = (code) => inServer('node', '--input-type=module', '-e', code);
const cli = (name, input) =>
  command(
    'docker',
    ['compose', 'exec', '-T', 'server', 'node', 'apps/server/dist/cli/main.js', name],
    { input: `${input}\n` },
  )
    .toString()
    .trim();

const writeEnv = (extra = []) =>
  writeFileSync(
    envFile,
    [
      'HD_DOMAIN=localhost',
      `HD_ENCRYPTION_KEY=${encryptionKey}`,
      // Not real: only turns on the redirect to Google, which the browser check answers itself.
      'HD_GOOGLE_CLIENT_ID=smoke-test',
      'HD_GOOGLE_CLIENT_SECRET=smoke-test',
      ...extra,
      '',
    ].join('\n'),
    { mode: 0o600 },
  );

/** Certificate authority of the Caddy that is answering, so that HTTPS is really verified. */
let ca;
function request(path, { method = 'GET', headers = {}, body, plain = false } = {}) {
  return new Promise((resolve, reject) => {
    const req = (plain ? http : https).request(
      { host: 'localhost', path, method, headers, ...(plain ? {} : { ca, agent: false }) },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString(),
          }),
        );
      },
    );
    req.setTimeout(60_000, () => req.destroy(new Error(`timeout: ${path}`)));
    req.on('error', reject);
    req.end(body);
  });
}
const write = { 'x-hd-csrf': '1', origin: 'https://localhost' };
const login = (secret, headers = {}) =>
  request('/api/auth/login', {
    method: 'POST',
    headers: { ...write, 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ password: secret, deviceLabel: 'smoke' }),
  });
async function cookieFor(secret) {
  const res = await login(secret);
  expect(res.status, 200, 'login');
  const cookie = res.headers['set-cookie'][0];
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) {
    if (!cookie.includes(flag)) throw new Error(`session cookie without ${flag}`);
  }
  return cookie.split(';')[0];
}

/** First message of the WebSocket, or the HTTP status that refused it. */
function firstMessage(cookie) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: 'localhost',
      path: '/ws',
      ca,
      agent: false,
      headers: {
        connection: 'Upgrade',
        upgrade: 'websocket',
        'sec-websocket-version': '13',
        'sec-websocket-key': randomBytes(16).toString('base64'),
        origin: 'https://localhost',
        ...(cookie ? { cookie } : {}),
      },
    });
    req.setTimeout(15_000, () => req.destroy(new Error('timeout: /ws')));
    req.on('error', reject);
    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('upgrade', (_res, socket, head) => {
      let data = head;
      const read = () => {
        const text = data.toString('utf8');
        const type = /"type":"([a-z.]+)"/.exec(text)?.[1];
        if (!type) return;
        socket.destroy();
        resolve(type);
      };
      socket.on('data', (chunk) => {
        data = Buffer.concat([data, chunk]);
        read();
      });
      read();
    });
    req.end();
  });
}

function upload(cookie, photo) {
  const boundary = randomBytes(12).toString('hex');
  return request('/api/photos', {
    method: 'POST',
    headers: { ...write, cookie, 'content-type': `multipart/form-data; boundary=${boundary}` },
    body: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\ncontent-disposition: form-data; name="photo"; filename="a"\r\n` +
          'content-type: application/octet-stream\r\n\r\n',
      ),
      photo,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  });
}

/** Synthetic picture made by the sharp of the image, in a container without the memory limit. */
const picture = (code) =>
  command('docker', [
    'run',
    '--rm',
    '--network=none',
    image,
    'node',
    '--input-type=module',
    '-e',
    `import sharp from 'sharp'; const max = 25 * 1024 * 1024;
     const out = await (async () => { ${code} })();
     process.stdout.write(out);`,
  ]);
const noise = (width, height, options) => `
  const raw = await sharp({ create: { width: ${width}, height: ${height}, channels: 3,
    noise: { type: 'gaussian', mean: 128, sigma: 30 } } }).raw().toBuffer();
  for (const quality of [80, 60, 45, 30, 20, 10]) {
    const out = await sharp(raw, { raw: { width: ${width}, height: ${height}, channels: 3 } })
      .jpeg({ quality, ${options} }).toBuffer();
    if (out.length < max) return out;
  }
  throw new Error('no quality fits');`;

const MiB = 1024 * 1024;
const memory = () => {
  const [peak, events] = inServer(
    'sh',
    '-c',
    'cat /sys/fs/cgroup/memory.peak; grep "^oom_kill " /sys/fs/cgroup/memory.events',
  ).split('\n');
  return { peak: Math.round(Number(peak) / MiB), kills: Number(events.split(' ')[1]) };
};
const containerOf = (service) => compose('ps', '-q', service);
const portOpen = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1', timeout: 2000 });
    socket.on('connect', () => resolve(true)).on('connect', () => socket.destroy());
    socket.on('error', () => resolve(false));
    socket.on('timeout', () => (socket.destroy(), resolve(false)));
  });

/** What must be true whichever way the panel is published. */
async function checkPublic(secret) {
  let cookie;
  await check('home page and API answer over verified HTTPS', async () => {
    const page = await request('/');
    expect(page.status, 200, 'home page');
    if (!page.text.includes('<div id="root">')) throw new Error('this is not the web app');
    const health = await request('/api/health');
    expect(health.status, 200, 'health');
    expect(JSON.parse(health.text).status, 'ok', 'health status');
    expect((await request('/ws/agent')).status, 404, 'the agent endpoint, from the internet');
  });
  await check('security headers', async () => {
    const { headers } = await request('/');
    for (const [name, part] of [
      ['strict-transport-security', 'max-age=31536000'],
      ['x-content-type-options', 'nosniff'],
      ['permissions-policy', 'geolocation=(self)'],
      ['content-security-policy', "form-action 'self' https://accounts.google.com"],
      ['content-security-policy', "frame-ancestors 'none'"],
    ]) {
      if (!headers[name]?.includes(part)) throw new Error(`${name} without ${part}`);
    }
    expect(headers.server, undefined, 'server header');
  });
  await check('login: refused when wrong, accepted when right', async () => {
    // A made-up client address must not get past the proxy: the attempt limit counts by address.
    const wrong = await login('wrong-password-here', { 'x-forwarded-for': '203.0.113.9' });
    expect(wrong.status, 401, 'wrong password');
    if (compose('logs', '--no-color', 'server').includes('203.0.113.9')) {
      throw new Error('the server believed an X-Forwarded-For sent by the client');
    }
    cookie = await cookieFor(secret);
    expect((await request('/api/auth/me', { headers: { cookie } })).status, 200, 'session');
  });
  await check('WebSocket: refused without login, snapshot with it', async () => {
    expect(await firstMessage(), 401, 'without login');
    expect(await firstMessage(cookie), 'snapshot', 'first message');
  });
  return cookie;
}

/**
 * Something on the machines of GitHub sometimes holds the port 443 for a moment. Only that is tried
 * again, saying who has the port; any other failure is a failure of the stack.
 */
async function start() {
  for (let left = 2; ; left--) {
    try {
      compose('up', '-d', '--no-build', '--wait', '--wait-timeout', '90');
      return;
    } catch (err) {
      if (left === 0 || !String(err.stderr).includes('address already in use')) throw err;
      console.log('A port of Caddy is busy. Trying again in 10 s. Who is listening:');
      try {
        console.log(command('sudo', ['-n', 'ss', '-ltnp']).toString());
      } catch {
        console.log('(could not list the ports)');
      }
      await sleep(10_000);
    }
  }
}

async function main() {
  if (existsSync(envFile)) throw new Error('deploy/.env exists: this would overwrite it.');
  writeEnv();

  await check('the stack starts and becomes healthy', start);
  await check('Caddy has its certificate', async () => {
    for (let i = 0; ; i++) {
      try {
        ca = compose('exec', '-T', 'caddy', 'cat', '/data/caddy/pki/authorities/local/root.crt');
        await request('/api/health');
        return;
      } catch (err) {
        if (i === 20) throw err;
        await sleep(500);
      }
    }
  });
  await check('only Caddy publishes ports; HTTP goes to HTTPS', async () => {
    const bindings = JSON.parse(
      docker('inspect', '-f', '{{json .HostConfig.PortBindings}}', containerOf('server')),
    );
    expect(Object.keys(bindings ?? {}).length, 0, 'published ports of the server');
    expect(await portOpen(3000), false, 'port 3000 of the host');
    const redirect = await request('/', { plain: true });
    expect(redirect.headers.location, 'https://localhost/', 'redirect of port 80');
  });
  await check('unprivileged user, read-only file system, no secret in the image', () => {
    expect(inServer('id', '-u'), '1000', 'user id');
    const attempt = 'touch /app/x 2>/dev/null && echo written || echo refused';
    expect(inServer('sh', '-c', attempt), 'refused', 'write outside /data');
    expect(inServer('sh', '-c', 'touch /tmp/x && echo written'), 'written', 'write in /tmp');
    expect(inServer('sh', '-c', 'ls -d /app/deploy 2>/dev/null || echo none'), 'none', 'deploy/');
    if (docker('image', 'inspect', image).includes(encryptionKey)) throw new Error('key in image');
  });
  await check('database migrated', () => {
    const migrations = readdirSync(join(root, 'apps/server/drizzle')).filter((f) =>
      f.endsWith('.sql'),
    );
    const applied = nodeInServer(`import D from 'better-sqlite3';
      const db = new D('/data/home-dash.db', { readonly: true });
      console.log(db.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get().n);`);
    expect(Number(applied), migrations.length, 'applied migrations');
  });
  await check('account created by the CLI in the container', () => {
    expect(cli('create-user', password), 'Account created.', 'create-user');
  });
  let cookie = await checkPublic(password);
  await check('browser: CSP, location, preview of a photo and the way to Google', () =>
    checkInBrowser({ origin: 'https://localhost', password, profile: join(work, 'chrome') }),
  );

  // Memory: the peak never goes down, so the photos go from the lightest to the heaviest.
  note('Memory limit of the server', '512 MB');
  note('Memory peak before any photo', `${memory().peak} MB`);
  const photos = [
    ['JPEG, 52 MP', noise(8660, 6000, '')],
    ['progressive JPEG, 24 MP', noise(6000, 4000, 'progressive: true')],
    [
      'interlaced PNG, 24 MP, 16 bits',
      `return sharp({ create: { width: 6000, height: 4000, channels: 4, background: '#3a75ddcc' } })
        .toColourspace('rgb16').png({ progressive: true, compressionLevel: 1 }).toBuffer();`,
    ],
  ];
  const files = [];
  for (const [name, code] of photos) {
    await check(`photo within the memory limit: ${name}`, async () => {
      const file = picture(code);
      files.push(file);
      const started = Date.now();
      const res = await upload(cookie, file);
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      const { peak, kills } = memory();
      note(
        `Photo: ${name}, ${(file.length / MiB).toFixed(1)} MB`,
        `HTTP ${res.status} in ${seconds} s, memory peak ${peak} MB, OOM kills ${kills}`,
      );
      expect(res.status, 201, 'upload');
      expect(kills, 0, 'processes killed for lack of memory');
    });
  }
  await check('two large photos at the same time', async () => {
    // Bytes after the end of a JPEG are ignored, and make a file the server has not seen.
    const again = files.slice(0, 2).map((file) => Buffer.concat([file, randomBytes(8)]));
    const results = await Promise.all(again.map((file) => upload(cookie, file)));
    const { peak, kills } = memory();
    note(
      'Two photos at once (52 MP and 24 MP)',
      `HTTP ${results.map((r) => r.status).join(' and ')}, memory peak ${peak} MB, OOM kills ${kills}`,
    );
    for (const res of results) expect(res.status, 201, 'upload');
    expect(kills, 0, 'processes killed for lack of memory');
  });

  const copy = join(work, 'copy.db');
  await check('database copy, password typed in a terminal, database restored', async () => {
    command('sh', ['backup-db.sh', copy]);
    // `script` gives the CLI a real terminal: the way the maintainer uses it.
    const line = 'docker compose exec server node apps/server/dist/cli/main.js reset-password';
    const terminal = spawn('script', ['-qec', line, '/dev/null'], { cwd: deploy });
    let screen = '';
    let answered = 0;
    terminal.stdout.on('data', (chunk) => {
      screen += chunk;
      const asked = (screen.match(/password: /g) ?? []).length;
      while (answered < asked) {
        answered += 1;
        terminal.stdin.write(`${newPassword}\r`);
      }
    });
    const timer = setTimeoutKill(terminal, 20_000);
    const code = await new Promise((resolve) => terminal.on('close', resolve));
    clearTimeout(timer);
    expect(code, 0, 'reset-password');
    if (screen.includes(newPassword)) throw new Error('the password was shown on the screen');
    expect((await login(newPassword)).status, 200, 'new password');
    expect((await login(password)).status, 401, 'old password');

    command('sh', ['restore-db.sh', copy]);
    compose('up', '-d', '--no-build', '--wait', '--wait-timeout', '90');
    expect((await login(password)).status, 200, 'password of the copy');
    expect((await login(newPassword)).status, 401, 'password newer than the copy');
    cookie = await cookieFor(password);
  });

  await check('behind another proxy: containers recreated, no port published', async () => {
    const before = inServer('sh', '-c', 'ls /data/photos/*.jpg | wc -l');
    compose('down');
    docker('network', 'create', network);
    writeEnv(['COMPOSE_FILE=compose.yaml:compose.shared-proxy.yaml']);
    compose('up', '-d', '--no-build', '--wait', '--wait-timeout', '90');
    expect(await portOpen(443), false, 'port 443 of the panel');
    expect(await portOpen(80), false, 'port 80 of the panel');

    // The other proxy of the machine, with the one block it needs.
    writeFileSync(join(work, 'Caddyfile'), 'localhost {\n\treverse_proxy home-dash:80\n}\n');
    const caddy = docker('inspect', '-f', '{{.Config.Image}}', containerOf('caddy'));
    docker(
      ...['run', '-d', '--name', front, '--network', network, '-p', '443:443'],
      ...['-v', `${join(work, 'Caddyfile')}:/etc/caddy/Caddyfile:ro`, caddy],
    );
    for (let i = 0; ; i++) {
      try {
        ca = docker('exec', front, 'cat', '/data/caddy/pki/authorities/local/root.crt');
        await request('/api/health');
        break;
      } catch (err) {
        if (i === 20) throw err;
        await sleep(500);
      }
    }
    expect(inServer('sh', '-c', 'ls /data/photos/*.jpg | wc -l'), before, 'photos kept');
    expect((await request('/api/auth/me', { headers: { cookie } })).status, 200, 'login kept');
  });
  await checkPublic(password);
}

function setTimeoutKill(child, ms) {
  return setTimeout(() => child.kill('SIGKILL'), ms);
}

function summary() {
  const bytes = Number(docker('image', 'inspect', '-f', '{{.Size}}', image));
  note('Image size (docker image inspect)', `${Math.round(bytes / 1e6)} MB`);
  note('Image size (docker image ls)', docker('image', 'ls', '--format', '{{.Size}}', image));
  const lines = [
    '### Production stack',
    '',
    '| Measure | Value |',
    '| --- | --- |',
    ...report.map(([name, value]) => `| ${name} | ${value} |`),
    '',
    ...passed.map((name) => `- [x] ${name}`),
    '',
  ].join('\n');
  console.log(`\n${lines}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines);
}

const ownsEnv = !existsSync(envFile);
try {
  await main();
} catch (err) {
  console.error(err);
  if (ownsEnv) console.error(compose('logs', '--no-color', '--tail', '60'));
  process.exitCode = 1;
} finally {
  try {
    summary();
  } catch (err) {
    console.error('no summary:', err.message);
  }
  if (ownsEnv && existsSync(envFile)) {
    // Only what this script created: its containers, its volumes, its network and its files.
    for (const args of [
      ['rm', '-f', front],
      ['compose', 'down', '-v'],
      ['network', 'rm', network],
    ]) {
      try {
        execFileSync('docker', args, { cwd: deploy, stdio: 'ignore' });
      } catch {
        // It was not created.
      }
    }
    rmSync(envFile, { force: true });
  }
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}

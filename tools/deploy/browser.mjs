// The checks only a real browser can make: what the Content-Security-Policy blocks, whether the
// page may ask for the location, and whether the form can leave for Google. Drives the Chrome of
// the machine through its debugging protocol, so no package is needed.
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

/** Synthetic position, in the middle of the ocean. */
const POSITION = { latitude: 0, longitude: 0, accuracy: 50 };
const WAIT_MS = 15_000;

function startChrome(profile) {
  const chrome = spawn(process.env.CHROME_PATH ?? 'google-chrome', [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--window-size=1280,800',
    // The certificate of the test is verified by smoke.mjs; Chrome has its own list.
    '--ignore-certificate-errors',
    'about:blank',
  ]);
  const address = new Promise((resolve, reject) => {
    let log = '';
    chrome.stderr.on('data', (chunk) => {
      log += chunk;
      const found = /DevTools listening on (ws:\S+)/.exec(log);
      if (found) resolve(found[1]);
    });
    chrome.on('error', reject);
    chrome.on('exit', () => reject(new Error(`Chrome closed: ${log.slice(-500)}`)));
  });
  return { chrome, address };
}

async function connect(address) {
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('no connection to Chrome'));
  });
  let last = 0;
  const waiting = new Map();
  const listeners = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id === undefined) {
      for (const listen of listeners) listen(message);
      return;
    }
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  return {
    listen: (fn) => listeners.push(fn),
    send: (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const id = ++last;
        waiting.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      }),
    close: () => socket.close(),
  };
}

export async function checkInBrowser({ origin, password, profile }) {
  const { chrome, address } = startChrome(profile);
  try {
    const browser = await connect(await address);
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => browser.send(method, params, sessionId);

    const problems = [];
    let google;
    browser.listen(({ method, params }) => {
      if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.text);
      // Chrome reports here what the CSP and the Permissions-Policy blocked.
      if (method === 'Log.entryAdded' && ['security', 'violation'].includes(params.entry.source)) {
        problems.push(params.entry.text);
      }
      if (method === 'Fetch.requestPaused') {
        // Google never receives anything: the answer comes from here.
        // Only the first one: the page then asks for its icon too.
        google ??= params.request.url;
        void send('Fetch.fulfillRequest', {
          requestId: params.requestId,
          responseCode: 200,
          body: Buffer.from('<title>stub</title>').toString('base64'),
        });
      }
    });
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) {
        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      }
      return result.value;
    };
    const until = async (what, test) => {
      const limit = Date.now() + WAIT_MS;
      while (Date.now() < limit) {
        if (await Promise.resolve(test()).catch(() => false)) return;
        await sleep(100);
      }
      const page = await evaluate('location.href + "\\n" + document.body.innerText').catch(String);
      throw new Error(`${what} did not happen. Problems: ${problems.join(' | ')}\nPage: ${page}`);
    };
    const press = (label) =>
      `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '${label}')`;

    await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable'].map((m) => send(m)));
    await send('Fetch.enable', { patterns: [{ urlPattern: 'https://accounts.google.com/*' }] });
    await browser.send('Browser.grantPermissions', { origin, permissions: ['geolocation'] });
    await send('Emulation.setGeolocationOverride', POSITION);

    await send('Page.navigate', { url: `${origin}/` });
    await until('the login page', () => evaluate('!!document.querySelector("[name=password]")'));
    await evaluate('document.querySelector("[name=password]").focus()');
    await send('Input.insertText', { text: password });
    await evaluate('document.querySelector("[name=password]").form.requestSubmit()');
    await until('the home page after the login', () =>
      evaluate('!!document.querySelector("nav") && !document.querySelector("[name=password]")'),
    );

    const latitude = await evaluate(`new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition((p) => resolve(p.coords.latitude),
        (e) => reject(new Error(e.message)), { timeout: 10000 }))`);
    if (latitude !== POSITION.latitude) throw new Error('the location was not given to the page');

    // The preview of the upload page: a picture made in the page, shown through a blob: address.
    await evaluate(`(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 8;
      const blob = await new Promise((done) => canvas.toBlob(done));
      const image = new Image();
      image.src = URL.createObjectURL(blob);
      await image.decode();
    })()`);

    await send('Page.navigate', { url: `${origin}/conexoes` });
    await until('the button of the Google account', () => evaluate(`!!${press('Conectar conta')}`));
    await evaluate(`${press('Conectar conta')}.click()`);
    await until('the redirect to Google', () => google !== undefined);
    const back = new URL(google).searchParams.get('redirect_uri');
    if (back !== `${origin}/api/connect/google/callback`) throw new Error(`return to ${back}`);

    if (problems.length > 0) throw new Error(`the browser complained: ${problems.join(' | ')}`);
    browser.close();
  } finally {
    chrome.removeAllListeners('exit');
    const closed = new Promise((resolve) => chrome.once('exit', resolve));
    chrome.kill('SIGKILL');
    await closed;
  }
}

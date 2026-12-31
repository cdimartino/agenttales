import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
// On a Mac that won't let apps register, Launch Services returns an empty list.
// Never print the list. A missing or unresponsive tool tells us nothing.
export function blocked({ platform = process.platform, env = process.env, list = () =>
  spawnSync('/usr/bin/lsappinfo', ['list'], { encoding: 'utf8', timeout: 5000 }) } = {}) {
  if (platform !== 'darwin') return false;
  if ('CODEX_SANDBOX' in env) return true;
  const { status, stdout } = list();
  return status === 0 && !stdout.trim();
}

export function ready() {
  if (blocked()) {
    const message = 'Chrome was not started, because this command is in a sandbox that blocks apps. Ask for leave to run the same command outside the sandbox.';
    throw Object.assign(Error(message), { stack: message });
  }
}

// node --test gives each file its own process, all with the same parent.
// An empty file reserves the first attempt. Publish the whole result at once.
let local, shared;
function reserve(file) {
  for (const name of fs.readdirSync(os.tmpdir())) {
    if (!/^agenttales-chrome-run-\d+(\.\d+)?$/.test(name)) continue;
    const old = path.join(os.tmpdir(), name);
    try {
      if (fs.lstatSync(old).mtimeMs < Date.now() - 3600000) fs.unlinkSync(old);
    } catch { /* another worker may already have removed it */ }
  }
  try { fs.writeFileSync(file, '', { flag: 'wx', mode: 0o600 }); }
  catch (e) { if (e.code !== 'EEXIST') throw e; return false; }
  return true;
}

function publish(result) {
  if (!shared) { local = result; return; }
  const next = shared + '.' + process.pid;
  fs.writeFileSync(next, result, { flag: 'wx', mode: 0o600 });
  fs.renameSync(next, shared);
}

export async function firstStart(start) {
  ready();
  let first = false;
  if (process.env.NODE_TEST_CONTEXT && !shared) {
    shared = path.join(os.tmpdir(), 'agenttales-chrome-run-' + process.ppid);
    first = reserve(shared);
  } else if (!shared && local === undefined) {
    local = '';
    first = true;
  }
  if (!first) {
    const until = Date.now() + 45000;
    for (;;) {
      const result = shared ? fs.readFileSync(shared, 'utf8') : local;
      if (result === 'ok') break;
      if (result) throw Error(result);
      if (Date.now() >= until) throw Error('The first start never finished.');
      await wait(50);
    }
  }
  let session;
  try { session = await start(); }
  catch (e) {
    if (e.code !== 'NO_CHROME') {
      publish('Chrome did not start earlier in this run, so it was not tried again. ' + e.message.replace(/\s+/g, ' '));
    } else if (first) publish('ok');
    throw e;
  }
  // A late success must never overwrite another worker's failure.
  if (first) {
    try { publish('ok'); }
    catch (e) { await session?.close(); throw e; }
  }
  return session;
}

function executable() {
  const { CHROME, LOCALAPPDATA, ProgramFiles, PATH } = process.env;
  const dirs = [ProgramFiles, process.env['ProgramFiles(x86)'], LOCALAPPDATA].filter(Boolean);
  const candidates = CHROME ? [CHROME] : [
    ...['/Applications', path.join(os.homedir(), 'Applications')].flatMap(dir =>
      ['Google Chrome', 'Chromium', 'Microsoft Edge'].map(app => path.join(dir, app + '.app/Contents/MacOS', app))),
    ...dirs.flatMap(dir => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe',
      'Chromium/Application/chrome.exe'].map(file => path.join(dir, file))),
    ...(PATH || '').split(path.delimiter).filter(Boolean).flatMap(dir =>
      ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable'].map(file => path.join(dir, file))),
  ];
  return candidates.find(file => fs.statSync(file, { throwIfNoEntry: false })?.isFile());
}

// Both programs print their own address after binding a free port.
export function start(command, args, stream, pattern, env = process.env) {
  const child = spawn(command, args, { env, stdio: ['ignore', stream === 'stdout' ? 'pipe' : 'ignore', 'pipe'] });
  // Chrome helpers can inherit stderr and outlive the browser on macOS.
  child.once('exit', () => {
    child.stdout?.destroy();
    child.stderr.destroy();
  });
  const closed = new Promise(resolve => child.once('close', resolve));
  const ready = new Promise((resolve, reject) => {
    let output = '', errors = '';
    const failed = reason => reject(new Error(reason + '\n' + errors.trim()));
    const timer = setTimeout(() => failed('No address after 20 seconds.'), 20000);
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-1500); });
    child.once('error', e => failed(e.message));
    closed.then(() => { clearTimeout(timer); failed('Stopped before printing its address.'); });
    child[stream].on('data', chunk => {
      output = (output + chunk).slice(-4096);
      const match = pattern.exec(output);
      if (match) { clearTimeout(timer); resolve(match[0].trim()); }
    });
  });
  async function stop() {
    if (child.pid && child.exitCode === null && !child.signalCode) {
      child.kill('SIGINT');
      const timer = setTimeout(() => child.kill('SIGKILL'), 4000);
      await closed;
      clearTimeout(timer);
    }
  }
  return { ready, stop, closed };
}

async function connect(address) {
  const socket = new WebSocket(address);
  const pending = new Map(), errors = new Map();
  let id = 0;
  await once(socket, 'open', { signal: AbortSignal.timeout(20000) });
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const n = ++id;
      if (socket.readyState !== WebSocket.OPEN) return reject(new Error('Chrome disconnected'));
      const timer = setTimeout(() => { pending.delete(n); reject(new Error(method + ' timed out')); }, 30000);
      pending.set(n, ({ result, error }) => {
        clearTimeout(timer);
        if (error) reject(new Error(method + ': ' + error.message)); else resolve(result);
      });
      socket.send(JSON.stringify({ id: n, method, params, sessionId }));
    });
  }
  socket.onclose = () => {
    for (const finish of pending.values()) finish({ error: { message: 'Chrome disconnected' } });
    pending.clear();
  };
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); return; }
    const list = errors.get(msg.sessionId), p = msg.params;
    if (!list) return;
    if (msg.method === 'Runtime.exceptionThrown') list.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && p.type === 'error') list.push(p.args.map(x => x.description ?? x.value).join(' '));
    if (msg.method === 'Log.entryAdded' && p.entry.level === 'error') list.push(p.entry.text);
    if (msg.method === 'Network.responseReceived' && p.response.status >= 400) list.push(p.response.status + ' ' + p.response.url);
  };
  async function open(url, { width = 1280, height = 800, dark = false } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    errors.set(sessionId, []);
    for (const domain of ['Runtime', 'Log', 'Network', 'Page']) await call(domain + '.enable');
    const size = (width, height) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await size(width, height);
    await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
    await call('Emulation.setFocusEmulationEnabled', { enabled: true });
    await call('Page.navigate', { url });
    async function evaluate(expression) {
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    async function until(expression, ms = 30000) {
      const end = Date.now() + ms;
      do {
        try { if (await evaluate(expression)) return; }
        catch (e) {
          // A reload can replace the page while Chrome is evaluating the condition.
          if (!/^Runtime\.evaluate: (Inspected target navigated or closed|Cannot find context)/.test(e.message)) throw e;
        }
        await wait(75);
      } while (Date.now() < end);
      throw new Error(`Timed out waiting for ${expression} at ${url}\n${errors.get(sessionId).join('\n')}`);
    }
    async function picture(file, { most = Infinity } = {}) {
      await until(`document.querySelector('#live')?.textContent.startsWith('Up to date')`);
      await evaluate('document.fonts.ready.then(() => true)');
      await size(await evaluate('innerWidth'), Math.min(most, await evaluate('document.documentElement.scrollHeight')));
      // A bounded screenshot may never scroll far enough to start a lazy image.
      await evaluate(`Promise.all([...document.images].map(img => {
        img.loading = 'eager';
        return img.decode();
      })).then(() =>
        new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))`);
      const { data } = await call('Page.captureScreenshot');
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    }
    return { eval: evaluate, until, size, picture, errors: errors.get(sessionId),
      type: text => call('Input.insertText', { text }),
      key: async key => { for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key }); },
      close: async () => { await send('Target.disposeBrowserContext', { browserContextId }); errors.delete(sessionId); },
    };
  }
  return { open, close: () => send('Browser.close') };
}

export async function chrome() {
  return firstStart(launch);
}

async function launch() {
  const file = executable();
  if (!file) throw Object.assign(new Error("Chrome isn't on this computer, so no pictures were taken. Install Chrome, or set CHROME to the program's full path."), { code: 'NO_CHROME' });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'agenttales-chrome-'));
  // Keep the Linux URL fetcher's temporary files inside the disposable profile.
  const env = process.platform === 'linux' ? { ...process.env, TMPDIR: profile } : process.env;
  const child = start(file, [
    '--headless', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--disable-breakpad',
    '--force-color-profile=srgb', '--use-mock-keychain', '--password-store=basic',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank',
  ], 'stderr', /ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+\s/, env);
  let browser;
  const interrupt = () => child.stop();
  process.once('SIGINT', interrupt);
  async function close() {
    if (browser) {
      browser.close().catch(() => {});
      await Promise.race([child.closed, wait(3000, null, { ref: false })]);
    }
    await child.stop();
    process.removeListener('SIGINT', interrupt);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  try {
    browser = await connect(await child.ready);
    return { open: browser.open, close };
  } catch (e) {
    await close();
    throw new Error(`Chrome couldn't start. A sandbox may be blocking it.\n${e.message}`);
  }
}

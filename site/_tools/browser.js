// The offline page renderer can't exercise the local server, Tab or the accessibility tree.
// Talk over a private pipe to one muted browser, never a running profile.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { firstStart } from '../../tools/look.js';

export async function browser(run, t) {
  let session;
  try { session = await firstStart(launch); }
  catch (e) {
    if (t && e.code === 'NO_CHROME') return t.skip('No Chrome. Set CHROME to its full path.');
    throw e;
  }
  try {
    await run(session.page);
    if (session.errors.length) throw Error(session.errors.join('\n'));
  } finally { await session.close(); }
}

// Some Linux images put a Chromium launcher on PATH alongside Chrome.
// The launcher may close the inherited debugging pipe.
export function browserPaths(env) {
  if (env.CHROME) return [env.CHROME];
  const dirs = (env.PATH || '').split(path.delimiter).filter(Boolean);
  return [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...[env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, 'Google/Chrome/Application/chrome.exe')),
    ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].flatMap(f => dirs.map(d => path.join(d, f))),
  ];
}

export function media(dark, still) {
  return [
    { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' },
    { name: 'prefers-reduced-motion', value: still ? 'reduce' : 'no-preference' },
  ];
}

async function launch() {
  const candidates = browserPaths(process.env);
  const file = candidates.find(f => fs.statSync(f, { throwIfNoEntry: false })?.isFile());
  if (!file) throw Object.assign(Error('Set CHROME to its full path.'), { code: 'NO_CHROME' });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  const child = spawn(file, ['--headless', '--mute-audio', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-pipe', '--user-data-dir=' + profile, '--no-first-run', '--use-mock-keychain',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-color-profile=srgb'],
  { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  let startup = '';
  child.stderr.on('data', chunk => {
    if (/no usable sandbox|namespace|sandbox_linux/i.test(chunk)) startup = 'sandbox unavailable';
    else if (/snapd|snap install/i.test(chunk)) startup = 'snap launcher';
  });
  const interrupt = () => child.kill('SIGTERM');
  process.once('SIGTERM', interrupt);
  process.once('SIGINT', interrupt);
  const closed = new Promise(resolve => child.once('close', () => {
    process.off('SIGTERM', interrupt);
    process.off('SIGINT', interrupt);
    resolve();
  }));
  const pending = new Map(), errors = [];
  let id = 0, data = '';
  function failed(error) {
    for (const finish of pending.values()) finish({ error });
    pending.clear();
  }
  child.on('error', failed);
  child.stdio[3].on('error', failed);
  child.stdio[4].on('error', failed);
  child.once('exit', () => {
    // A surviving Chrome helper may keep stderr open after the browser exits.
    child.stderr.destroy();
    failed(Error('Browser closed'));
  });
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      if (child.exitCode !== null || child.signalCode) return reject(Error('Browser closed'));
      const timer = setTimeout(() => { pending.delete(n); reject(Error(method + ' timed out')); }, 20000);
      const n = ++id;
      pending.set(n, msg => {
        clearTimeout(timer);
        if (msg.error) reject(Error(method + ': ' + msg.error.message));
        else resolve(msg.result);
      });
      child.stdio[3].write(JSON.stringify({ method, params, id: n, sessionId }) + '\0');
    });
  }
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    const parts = (data + chunk).split('\0');
    data = parts.pop();
    for (const line of parts) {
      const msg = JSON.parse(line), p = msg.params;
      if (msg.id) { pending.get(msg.id)?.(msg); pending.delete(msg.id); }
      else if (msg.method === 'Runtime.exceptionThrown' || (msg.method === 'Runtime.consoleAPICalled' && p.type === 'error')
        || (msg.method === 'Log.entryAdded' && p.entry.level === 'error' && !p.entry.text.includes('ERR_BLOCKED_BY_CLIENT')))
        errors.push(line.slice(0, 500));
      else if (msg.method === 'Network.requestWillBeSent' && /^https?:/.test(p.request.url)
        && new URL(p.request.url).hostname !== '127.0.0.1') errors.push(p.request.url);
    }
  });

  async function page(width, dark, visit, height = 800, deviceScaleFactor = 1, still = false) {
    const { browserContextId } = await send('Target.createBrowserContext');
    try {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const call = (method, params) => send(method, params, sessionId);
      const evaluate = async expression => {
        const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
        return result.value;
      };
      async function until(expression) {
        const end = Date.now() + 12000;
        for (;;) {
          // A link can replace the execution context between two polls.
          // Only retry the wait condition, never the click that got us here.
          try { if (await evaluate(expression)) return; }
          catch (e) {
            if (!/^Runtime\.evaluate: (Inspected target navigated or closed|Cannot find context)/.test(e.message)) throw e;
          }
          if (Date.now() > end) throw Error(expression + ' ' + errors.join());
          await wait(50);
        }
      }
      await Promise.all(['Runtime', 'Log', 'Network', 'Page'].map(d => call(d + '.enable')));
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
      await call('Emulation.setEmulatedMedia', { features: media(dark, still) });
      await call('Emulation.setFocusEmulationEnabled', { enabled: true });
      return await visit({ call, evaluate, until });
    } finally { await send('Target.disposeBrowserContext', { browserContextId }); }
  }
  async function close() {
    // Let Chromium finish writing the profile before removing it on Linux.
    send('Browser.close').catch(() => {});
    const timer = setTimeout(() => child.kill('SIGKILL'), 4000);
    await closed;
    clearTimeout(timer);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  try {
    await send('Browser.getVersion');
    return { page, errors, close };
  } catch (e) {
    await close();
    if (startup) e.message += ' (' + startup + ')';
    throw e;
  }
}

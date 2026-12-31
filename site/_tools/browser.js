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

async function launch() {
  const candidates = process.env.CHROME ? [process.env.CHROME] : [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...[process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, 'Google/Chrome/Application/chrome.exe')),
    ...process.env.PATH.split(path.delimiter).flatMap(d => ['chromium', 'google-chrome', 'chromium-browser'].map(f => path.join(d, f))),
  ];
  const file = candidates.find(f => fs.statSync(f, { throwIfNoEntry: false })?.isFile());
  if (!file) throw Object.assign(Error('Set CHROME to its full path.'), { code: 'NO_CHROME' });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  const child = spawn(file, ['--headless', '--mute-audio', '--disable-gpu', '--hide-scrollbars',
    '--remote-debugging-pipe', '--user-data-dir=' + profile, '--no-first-run', '--use-mock-keychain',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-color-profile=srgb'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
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
  child.once('exit', () => failed(Error('Browser closed')));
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

  async function page(width, dark, visit, height = 800, deviceScaleFactor = 1) {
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
      await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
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
    throw e;
  }
}

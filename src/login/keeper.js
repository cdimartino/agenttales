import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { loadConfig, readJson, writeJson } from '../config.js';
import { marker } from './files.js';
import { programs } from './places.js';

export async function answers(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/projects`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
    return Array.isArray((await r.json()).projects);
  } catch { return false; }
}

export function logger({ record, log, old }) {
  return line => {
    if (!fs.existsSync(record)) return;
    const text = `${new Date().toISOString()} ${line.slice(0, 2000)}\n`;
    const stat = fs.lstatSync(log, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw new Error(`Can't write ${log} safely.`);
    const rotate = stat && stat.size + Buffer.byteLength(text) > 256 * 1024;
    if (rotate) fs.renameSync(log, old);
    const header = !stat?.size || rotate ? marker + '\n' : '';
    fs.appendFileSync(log, header + text, { mode: 0o600 });
  };
}

export function launch(args, cwd, say) {
  const child = spawn(process.execPath, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let timer, error;
  const page = { pid: child.pid, last: '', ended: false, stop() {
    if (page.ended || timer) return;
    child.kill();
    timer = setTimeout(() => child.kill('SIGKILL'), 3000);
  } };
  // Bound even a line that never ends.
  for (const stream of [child.stdout, child.stderr]) {
    let pending = '';
    function line() {
      if (pending) say(page.last = pending.trimEnd());
      pending = '';
    }
    stream.setEncoding('utf8').on('data', chunk => {
      const parts = chunk.split('\n');
      for (const [i, part] of parts.entries()) {
        if (i) line();
        pending += part.slice(0, 2000 - pending.length);
      }
    }).on('end', line);
  }
  child.once('error', e => { error = e.message; });
  page.done = new Promise(resolve => child.once('close', (code, signal) => {
    clearTimeout(timer);
    page.ended = true;
    resolve(error || signal || `exit ${code}`);
  }));
  return page;
}

export async function keep({ start, answers, on, sleep, now, say, save, port }) {
  let waiting = false, alreadyThere = false, failures = [], current;
  function state(state, page = null, why = '') {
    if (on()) save({ state, page, port: current, since: new Date(now()).toISOString(), failures: failures.length, why });
  }
  async function retry(why) {
    failures = failures.filter(t => now() - t < 600000);
    failures.push(now());
    if (failures.length >= 5) {
      say('Gave up after five failures in ten minutes. ' + why);
      state('gave-up', null, why);
      return false;
    }
    const seconds = [1, 5, 15, 60][failures.length - 1];
    say(`${why} Trying again in ${seconds} s.`);
    state('starting', null, why);
    await sleep(seconds * 1000);
    return true;
  }
  while (on()) {
    try { current = port(); }
    catch (e) {
      waiting = alreadyThere = false;
      current = null;
      if (!await retry(e.message)) return;
      continue;
    }
    if (alreadyThere || await answers(current)) {
      alreadyThere = false;
      if (!on()) break;
      if (!waiting) {
        say(`AgentTales already answers on port ${current}. Waiting for it to stop.`);
        state('waiting');
      }
      waiting = true;
      await sleep(30000);
      continue;
    }
    if (!on()) break;
    waiting = false;
    const page = start(current);
    state('starting', page.pid);
    while (on() && !page.ended) {
      if (await answers(current)) {
        if (!page.ended) state('running', page.pid);
        break;
      }
      await sleep(250);
    }
    if (!on()) page.stop();
    const result = await page.done;
    if (!on()) break;
    alreadyThere = await answers(current);
    if (alreadyThere) continue;
    if (!on()) break;
    const why = `Page stopped (${result}).${page.last ? ' ' + page.last : ''}`;
    if (!await retry(why)) return;
  }
}

export async function runKeeper(p) {
  const record = readJson(p.record, null);
  if (!record) throw new Error('Run "agenttales login on" first.');
  const { app } = programs(p), say = logger(p);
  const controller = new AbortController();
  let page;
  const on = () => !controller.signal.aborted && fs.existsSync(p.record);
  function save(s) {
    if (fs.existsSync(p.record)) writeJson(p.state, { marker, pid: process.pid, node: process.execPath, app, ...s });
  }
  function stop() {
    controller.abort();
    page?.stop();
  }
  const poll = setInterval(() => { if (!on()) stop(); }, 1000);
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  try {
    await keep({ answers, on, say, save, now: Date.now,
      sleep: ms => delay(ms, null, { signal: controller.signal }).catch(() => {}),
      port: () => record.port ?? Number(loadConfig().port),
      start(port) {
        const args = [app, '--no-open', '--port', String(port)];
        if (record.readOnly) args.push('--read-only');
        return page = launch(args, p.home, say);
      },
    });
    if (controller.signal.aborted) save({ state: 'stopped', page: null, port: record.port ?? null, failures: 0, why: '', since: new Date().toISOString() });
  } finally {
    clearInterval(poll);
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
    page?.stop();
    await page?.done;
  }
}

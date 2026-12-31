import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import http from 'node:http';
import { once } from 'node:events';
import { room } from '../test/help.js';
import { setTimeout as wait } from 'node:timers/promises';
import { createInterface } from 'node:readline';
import { saveConfig } from '../src/config.js';
import { demoFolders } from '../src/commands/demo.js';
import { Watch } from '../src/watch.js';
import { serve } from '../src/server.js';
import { chrome } from '../tools/look.js';
import fs from 'node:fs';

const app = 'menubar/build/AgentTales.app/Contents/MacOS/AgentTales';
const mac = { skip: process.env.AGENTTALES_TRY_MENUBAR !== '1' };
const run = (...args) => promisify(execFile)(app, args, { timeout: 20000 });

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

test('list groups projects, counts cards and keeps plain text and whole characters', mac, async t => {
  room(t);
  const entry = (name, data) => ({ name, slug: name.slice(0, 1), waiting: 0, doing: 0, working: 0, ...data });
  const projects = [
    entry('Bad', { done: null, total: null, problem: 'Check\nsettings' }),
    entry('Active', { doing: 2, working: 1, done: 3, total: 9 }),
    entry('Z', { waiting: 3, you: '3 cards need you' }),
    entry('C', { waiting: 1, last: '2026-11-11', you: '<b>\n' + 'a'.repeat(55) + '👨‍👩‍👧' + 'x'.repeat(400) }),
    entry('D', { waiting: 1, last: '2026-11-12' }),
    entry('Empty', { total: 0, done: 0 })
  ];
  const base = await listen(t, http.createServer((req, res) => {
    res.end(JSON.stringify({ projects, problems: [{ board: 'File', problem: 'Missing' }] }));
  }));
  const list = JSON.parse((await run('--list', '--url', base)).stdout);
  assert.equal(list.count, 5);
  assert.deepEqual(list.rows.map(x => x.name), ['D', 'C', 'Z', 'Active', 'Bad', 'Empty']);
  assert.deepEqual(list.rows.map(x => x.group), ['Needs you', 'Needs you', 'Needs you', 'Under way', 'Everything else', 'Everything else']);
  assert.equal(list.rows[1].detail, '<b> ' + 'a'.repeat(55) + '👨‍👩‍👧');
  assert.equal(list.rows[3].detail, '3 of 9 done, 1 being worked on, 1 paused');
  assert.equal(list.rows[4].detail, 'Check settings');
  assert.equal(list.rows[5].detail, 'No cards yet');
  assert.deepEqual(list.problems, ['File: Missing']);
});

test('the menu accepts only a local HTTP page', mac, async t => {
  room(t);
  for (const url of ['https://example.test', 'http://localhost.example:1', 'file:///etc']) {
    await assert.rejects(run('--list', '--url', url), /local/i);
  }
});

const check = 'menubar/build/AgentTalesCheck.app/Contents/MacOS/AgentTalesCheck';
async function until(condition, ms = 15000) {
  const end = Date.now() + ms;
  while (!await condition()) {
    if (Date.now() > end) throw Error('Timed out: ' + condition);
    await wait(50);
  }
}

function follow(t, base, fast = false, ...args) {
  const child = spawn(fast ? check : app, ['--follow', '--url', base, ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
  const done = once(child, 'exit');
  const lines = [];
  createInterface({ input: child.stdout }).on('line', line => lines.push(JSON.parse(line)));
  async function stop() { child.kill(); await done; }
  t.after(stop);
  return { lines, stop, saw: fn => until(() => {
    assert.equal(child.exitCode, null, 'stopped before reporting');
    return lines.some(fn);
  }) };
}

test('list the demo in the same order and words as its figures', mac, async t => {
  saveConfig({ folders: demoFolders(room(t)), port: 1 });
  const watch = new Watch();
  await watch.start();
  const server = await serve(watch, { port: 0 });
  t.after(() => { watch.stop(); server.close(); });
  const { projects } = await (await fetch('http://127.0.0.1:' + server.address().port + '/api/projects')).json();
  const list = JSON.parse((await run('--list', '--demo')).stdout);
  const rank = p => p.waiting ? 2 : p.doing ? 1 : 0;
  projects.sort((a,b) => rank(b) - rank(a) || (b.last || '').localeCompare(a.last || '') || a.name.localeCompare(b.name));
  assert.equal(list.count, projects.reduce((n, p) => n + p.waiting, 0));
  assert.equal(list.rows.length, 3);
  assert.deepEqual(list.rows.map(r => r.name), projects.map(p => p.name));
  for (const [i, p] of projects.entries()) {
    assert.equal(list.rows[i].detail, (p.you ? p.you + '\n' : '') + p.done + ' of ' + p.total + ' done'
      + (p.working ? ', ' + p.working + ' being worked on' : '')
      + (p.doing > p.working ? ', ' + (p.doing-p.working) + ' paused' : ''));
  }
});

test('a running page survives a 12 second restart gap and quitting the menu', mac, async t => {
  room(t);
  const server = http.createServer((_, res) => res.end('{"projects":[],"problems":[]}'));
  const base = await listen(t, server);
  const m = follow(t, base);
  await m.saw(x => x.count === 0);
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await wait(12000);
  server.listen(Number(new URL(base).port), '127.0.0.1');
  await once(server, 'listening');
  await until(() => m.lines.filter(x => x.count === 0 && !x.starting).length > 1);
  await m.stop();
  assert.equal((await fetch(base)).status, 200);
});

test('starts a missing page, reports status first and stops its own child on TERM', mac, async t => {
  room(t);
  const server = http.createServer();
  const base = await listen(t, server);
  await new Promise(resolve => server.close(resolve));
  saveConfig({ port: Number(new URL(base).port) });
  const m = follow(t, base);
  await m.saw(x => x.count === 0 && x.starting);
  await m.saw(x => x.count === 0 && !x.starting);
  assert.equal((await fetch(base)).status, 200);
  await m.stop();
  await assert.rejects(fetch(base));
});

test('a missing launcher still discovers a page that starts later', mac, async t => {
  room(t);
  const server = http.createServer((_, res) => res.end('{"projects":[],"problems":[]}'));
  const base = await listen(t, server);
  await new Promise(resolve => server.close(resolve));
  const m = follow(t, base, true, '--missing');
  await m.saw(x => x.stopped && x.issue.includes('find Node'));
  server.listen(Number(new URL(base).port), '127.0.0.1');
  await once(server, 'listening');
  const start = Date.now();
  await until(() => m.lines.some(x => x.count === 0 && !x.stopped && !x.issue), 8000);
  t.diagnostic('rediscovered in ' + (Date.now() - start) + ' ms');
  await m.stop();
  assert.equal((await fetch(base)).status, 200);
});

test('an explicit port can start alongside a login service on another port', mac, async t => {
  room(t);
  const keeper = await listen(t, http.createServer((_, res) => res.end('{"projects":[],"problems":[]}')));
  const server = http.createServer();
  const base = await listen(t, server);
  await new Promise(resolve => server.close(resolve));
  const m = follow(t, base, true, '--keeper', keeper);
  await until(() => m.lines.some(x => x.count === 0 && !x.starting), 8000);
  assert.equal((await fetch(base)).status, 200);
  await m.stop();
  await assert.rejects(fetch(base));
  assert.equal((await fetch(keeper)).status, 200);
});

test('another service on the port gets five attempts and an explanation', mac, async t => {
  room(t);
  const base = await listen(t, http.createServer((_, res) => res.end('elsewhere')));
  const m = follow(t, base, true);
  await m.saw(x => x.stopped);
  assert.match(m.lines.at(-1).issue, /Something else is using port/);
  assert.equal(m.lines.length, 10); // one status and one exit per attempt
});

test('five changes reach both the menu and the live page within ten seconds', mac, async t => {
  const d = room(t), cards = [];
  const write = () => fs.writeFileSync(d + '/agenttales.json', JSON.stringify({ name: 'Waves', cards }));
  write();
  saveConfig({ folders: [d] });
  const watch = new Watch();
  await watch.start();
  const server = await serve(watch, { port: 0 });
  t.after(() => { watch.stop(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const m = follow(t, base);
  await m.saw(x => x.count === 0);
  const browser = await chrome();
  t.after(() => browser.close());
  const page = await browser.open(base);
  await page.until('document.querySelector("#title").textContent.includes("Nothing")');
  for (const offset of [0, 850, 2100, 300, 1400]) {
    await wait(offset);
    const n = cards.push({ state: 'doing', waiting: 'Ready?' });
    const start = Date.now();
    write();
    const elapsed = () => Date.now() - start;
    const times = await Promise.all([
      m.saw(x => x.count === n).then(elapsed),
      page.until('document.querySelector("#title").textContent.startsWith("' + n + ' thing")').then(elapsed)
    ]);
    t.diagnostic('menu and page (ms): ' + times.join(', '));
    assert.ok(Math.max(...times) < 10000);
  }
  assert.deepEqual(page.errors, []);
});

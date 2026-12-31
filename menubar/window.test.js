import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { kangentic, room } from '../test/help.js';
import http from 'node:http';
import { once } from 'node:events';
import { Watch } from '../src/watch.js';
import { serve } from '../src/server.js';
import { mkdirSync } from 'node:fs';

const check = 'menubar/build/AgentTalesCheck.app/Contents/MacOS/AgentTalesCheck';
const mac = { skip: process.env.AGENTTALES_TRY_MENUBAR !== '1' };
const run = (...args) => promisify(execFile)(check, args, { timeout: 90000 });

test('native menu announces counts and details and keeps each item on refresh', mac, async t => {
  room(t);
  const { stdout } = await run('--menu', '--demo');
  const menu = JSON.parse(stdout);
  assert.equal(menu.label, 'AgentTales, 2 things need you');
  assert.equal(menu.rows.length, 3);
  assert.ok(menu.rows.some(x => x.startsWith('Ridgeline, ') && x.includes('done')));
  assert.ok(menu.kept);
  assert.deepEqual(menu.actions, ['All projects', 'Open at login', 'Quit AgentTales']);
});

test('a picked page waits for AgentTales, then opens under the window buttons', mac, async t => {
  room(t);
  const { stdout } = await run('--start', '--demo');
  assert.deepEqual(JSON.parse(stdout), { waiting: true, title: 'Ridgeline', visible: true });
});

async function report(...args) {
  const { stdout } = await run(...args);
  return Object.assign({}, ...stdout.trim().split('\n').map(line => JSON.parse(line)));
}

test('windows across the right or bottom edge keep their position on every display', mac, async t => {
  room(t);
  const { frames } = await report('--edges', '--demo');
  assert.ok(frames.length >= 2);
  assert.deepEqual(frames.map(pair => pair[1]), frames.map(pair => pair[0]));
});

test('demo windows in both appearances, back, links and muted film', mac, async t => {
  room(t);
  mkdirSync('menubar/build/pictures', { recursive: true });
  const r = await report('--windows', '--demo');
  assert.deepEqual(r.appearances, ['light-1000', 'light-390', 'dark-1000', 'dark-390']);
  assert.deepEqual(r.links, ['https://example.test/one', 'https://example.test/two', 'http://localhost:1/']);
  assert.equal(r.internal, true);
  assert.equal(r.destination, 'All projects');
  assert.equal(r.back, 'Back');
  assert.equal(r.reselected, true);
  assert.ok(r.film >= 1);
});

test('Edit menu, remembered frame and draft, one answer to a stand-in', mac, async t => {
  const dir = room(t), calls = [];
  const fake = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const j = JSON.parse(body);
    if (j.method === 'tools/call') calls.push(j.params);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Mcp-Session-Id': 'test' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: j.id, result: { serverInfo: { name: 'kangentic' }, content: [{ type: 'text', text: 'ok' }] } }));
  });
  fake.listen(0, '127.0.0.1');
  await once(fake, 'listening');
  t.after(() => fake.close());
  kangentic(dir, { url: 'http://127.0.0.1:' + fake.address().port + '/mcp' }).db.close();
  const watch = new Watch();
  await watch.start();
  const server = await serve(watch, { port: 0 });
  t.after(() => { watch.stop(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const r = await report('--answer', '--url', base);
  assert.ok(r.copied && r.pasted && r.draft && r.reopened && r.sent, JSON.stringify(r));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'kangentic_resume_task');
  assert.equal(calls[0].arguments.taskId, 'a4');
  assert.equal(calls[0].arguments.message.split('\n')[0], 'Radio, please');
  assert.equal((await report('--frame', '--url', base)).frame, r.frame);
});

test('register and remove the check bundle as a login item', {
  skip: process.env.AGENTTALES_TRY_MENUBAR_LOGIN !== '1'
}, async t => {
  room(t);
  const result = await report('--login', '--demo');
  t.diagnostic(JSON.stringify(result));
  assert.ok(['enabled', 'requiresApproval'].includes(result.login));
  assert.equal(result.removed, true);
});

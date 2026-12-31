import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { serve } from '../src/server.js';
import { collect, load, size, tidy, titleFrom } from '../src/shipped.js';
import { Watch } from '../src/watch.js';
import { PNG, cli, kangentic, room } from './help.js';

const start = async (t, opt = {}) => { const w = new Watch(); await w.find(); for (const s of w.state.values()) w.read(s); const s = await serve(w, { port: 0, ...opt }); t.after(() => { s.closeAllConnections(); s.close(); }); return { w, port: s.address().port, base: `http://localhost:${s.address().port}` }; };
const raw = (port, p, headers, method = 'GET', body) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, path: p, method, headers }, x => { let s = ''; x.on('data', c => s += c).on('end', () => ok({ code: x.statusCode, headers: x.headers, body: s })); }); r.on('error', no); r.end(body); });

/** A stand-in for Kangentic's local server that writes down what it is asked. */
async function fake(t, { refuse, land, name = 'kangentic' } = {}) {
  const calls = [], s = http.createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c; const j = JSON.parse(b), a = j.params?.arguments; if (j.method === 'tools/call') { calls.push([j.params.name, a, q.headers.authorization]); land?.(j.params.name, a); }
    r.writeHead(200, { 'Content-Type': 'application/json', 'Mcp-Session-Id': 's' }); r.end(JSON.stringify(j.id ? { jsonrpc: '2.0', id: 1, result: j.method === 'tools/call' ? { isError: refuse === j.params.name, content: [{ type: 'text', text: refuse === j.params.name ? '[Project: x] Nothing is paused' : 'ok' }] } : { serverInfo: { name } } } : {}));
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => { s.closeAllConnections(); s.close(); }); return { calls, url: `http://127.0.0.1:${s.address().port}/mcp` };
}
const answer = async (base, body, headers = {}) => { const d = await (await fetch(base + '/api/projects/lamp-shop')).json(); const r = await fetch(base + '/api/answer', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, 'X-AgentTales-Key': d.answers.key, ...headers }, body: JSON.stringify({ project: 'lamp-shop', once: 'one', ...body }) }); return [r.status, await r.json()]; };

test('finished work gets its words and pictures', async t => {
  const { db } = kangentic(room(t)), w = new Watch(); await w.find(); const [s] = w.state.values(); w.read(s); await collect(s.project, s.board.cards);
  const [colours, lamp] = w.page(s).shipped; assert.equal(colours.text, 'Lamps come in four colours.', 'the agent’s own words come first'); assert.equal(colours.media[0].title, 'Four shade colours'); assert.equal(colours.media[0].w, 900);
  assert.equal(lamp.text, 'Made the lamp brighter.'); assert.deepEqual(lamp.media.map(m => m.title), ['New lamp'], 'from its commits, without the old state or the tiny one'); assert.equal(lamp.auto, true); db.close();
});
test('agenttales shipped works from an agent’s worktree, and wins over what was found', async t => {
  const d = room(t), { db, repo, git } = kangentic(d), tree = path.join(d, 'tree'); git('worktree', 'add', '-q', tree); fs.writeFileSync(path.join(d, 'a=b.png'), PNG(640, 480));
  const r = cli(['shipped', '#1', '--say', 'The lamp is **twice** as bright.', '--show', `${path.join(d, 'a=b.png')}`, '--show', `${path.join(repo, 'docs/new-lamp.png')}=The new lamp`], { cwd: tree }); assert.equal(r.code, 0, r.out);
  const e = load('kangentic:p1')[1]; assert.equal(e.text, 'The lamp is twice as bright.'); assert.equal(e.media[1].title, 'The new lamp');
  assert.equal(cli(['shipped', '1', '--say', 'Only new words'], { cwd: tree }).code, 0); assert.equal(load('kangentic:p1')[1].media.length, 2);
  for (const [a, why] of [[['shipped', '99', '--say', 'x'], /no card 99/], [['shipped', '1', '--show', 'nope.png'], /no file/], [['shipped', '1'], /something to save/], [['shipped'], /which card/]]) { const x = cli(a, { cwd: tree }); assert.equal(x.code, 1); assert.match(x.out, why); }
  assert.match(cli(['shipped', '1', '--say', 'x'], { cwd: d }).out, /isn't one of your projects/); assert.equal(git('status', '--porcelain', '--', 'docs'), '', 'the project is not touched'); db.close();
});
test('pages: only for this computer, and films can be sought in', async t => {
  const { db } = kangentic(room(t)), { w, port, base } = await start(t); await w.ship();
  assert.equal((await fetch(base + '/')).status, 200); assert.equal((await fetch(base + '/p/lamp-shop')).status, 200);
  for (const host of ['evil.example', `evil.example:${port}`, `localhost.evil.example:${port}`]) assert.equal((await raw(port, '/api/projects', { Host: host })).code, 403);
  const r = await raw(port, '/api/projects', { Host: `localhost:${port}`, Origin: 'http://evil.example' }); assert.equal(r.headers['access-control-allow-origin'], undefined); assert.equal(r.headers['x-frame-options'], 'DENY'); assert.ok(!/repo|Bearer|\.kangentic/.test(r.body), 'no paths or keys');
  const src = (await (await fetch(base + '/api/projects/lamp-shop')).json()).shipped[0].media[0].src, part = await fetch(base + src, { headers: { Range: 'bytes=0-9' } }); assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 10);
  for (const p of ['/shipped/..%2f/answers.json', '/shipped/kangentic-p1/shipped.json', '/shipped/%2e%2e/config.json', '/../package.json', '/p/nothing-here/..']) assert.equal((await raw(port, p, { Host: `localhost:${port}` })).code, 404, p); db.close();
});
test('an answer reaches the card’s agent once, and only from AgentTales’s own page', async t => {
  const k = await fake(t), { db } = kangentic(room(t), { url: k.url }), { port, base } = await start(t);
  for (const h of [{ Origin: 'http://evil.example' }, { Origin: 'null' }, { 'X-AgentTales-Key': 'wrong' }, { 'Content-Type': 'text/plain' }, { 'Sec-Fetch-Site': 'cross-site' }]) assert.equal((await answer(base, { card: '4', text: 'Radio' }, h))[0], 403, JSON.stringify(h));
  assert.equal(k.calls.length, 0); assert.equal((await answer(base, { card: '4', text: ' ' }))[0], 400); assert.equal((await answer(base, { card: '3', text: 'hello' }))[0], 409, 'a card that isn’t waiting');
  const [code, r] = await answer(base, { card: '4', text: 'Radio, please' }); assert.equal(code, 200); assert.equal(r.state, 'sent'); assert.equal((await answer(base, { card: '4', text: 'Radio, please' }))[1].ref, r.ref);
  assert.equal(k.calls.length, 1); const [name, a, auth] = k.calls[0]; assert.equal(name, 'kangentic_resume_task'); assert.equal(a.taskId, 'a4'); assert.match(a.message, /^Radio, please\n/); assert.equal(auth, 'Bearer made-up');
  assert.equal((await raw(port, '/api/answer', { Host: `localhost:${port}` }, 'GET')).code, 404); db.close();
});
test('feedback lands in the backlog, and is only called sent when it is seen there', async t => {
  let db; const k = await fake(t, { land: (n, a) => /yes/.test(a.description) && db.prepare('insert into backlog_tasks values(?,?)').run('x', a.description) }); ({ db } = kangentic(room(t), { url: k.url })); const { base } = await start(t);
  assert.equal((await answer(base, { text: 'yes, I like it' }))[1].state, 'sent'); assert.equal((await answer(base, { text: 'hm', once: 'two' }))[1].state, 'unsure'); assert.equal(k.calls[0][1].column, 'Backlog'); db.close();
});
test('when nothing is paused the answer is left for the next agent, and a closed Kangentic is said so', async t => {
  const k = await fake(t, { refuse: 'kangentic_resume_task' }), d = room(t), { db, repo } = kangentic(d, { url: k.url }), { base } = await start(t);
  assert.equal((await answer(base, { card: '4', text: 'Radio' }))[1].state, 'held'); fs.writeFileSync(path.join(repo, '.kangentic/mcp-config.json'), JSON.stringify({ mcpServers: { kangentic: { url: 'http://127.0.0.1:9/mcp' } } }));
  const [, r] = await answer(base, { card: '4', text: 'Radio', once: 'two' }); assert.equal(r.state, 'failed'); assert.match(r.say, /isn’t running/);
  // Keep even the run without the address check on this computer.
  const local = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (new URL(url).hostname === 'evil.example') throw Error('unexpected external request');
    return local(url, options);
  });
  fs.writeFileSync(path.join(repo, '.kangentic/mcp-config.json'), JSON.stringify({ mcpServers: { kangentic: { url: 'http://evil.example/mcp' } } })); assert.match((await answer(base, { card: '4', text: 'Radio', once: 'three' }))[1].say, /can’t be found/, 'never sent to another computer'); db.close();
});
test('read only means nothing is sent', async t => { const { db } = kangentic(room(t)), { base } = await start(t, { readOnly: true }); assert.equal((await answer(base, { card: '4', text: 'x' }))[0], 403); db.close(); });
test('a board that breaks keeps its last good copy', async t => {
  const { db } = kangentic(room(t)), w = new Watch(); await w.find(); const [s] = w.state.values(); w.read(s); assert.equal(w.summary(s).done, 2);
  db.exec('alter table tasks rename column title to name'); s.stamp = null; w.read(s); assert.equal(w.summary(s).done, 2); assert.match(w.summary(s).problem, /update AgentTales/); db.close();
});
test('commands: add, status, remove, doctor and mistakes', t => {
  const d = room(t), f = path.join(d, 'Boats'); fs.mkdirSync(f); fs.writeFileSync(path.join(f, 'agenttales.json'), JSON.stringify({ name: 'Boats', cards: [{ id: 1, title: 'a', state: 'done' }] }));
  assert.match(cli(['add', d]).out, /No board was found/); assert.equal(cli(['add', f]).code, 0); assert.match(cli(['status']).out, /Boats: 1 of 1 done/); assert.equal(JSON.parse(cli(['status', '--json']).out).projects[0].total, 1);
  assert.equal(cli(['doctor']).code, 0); assert.equal(cli(['remove', 'boats']).code, 0); assert.match(cli(['status']).out, /No boards/); assert.ok(fs.existsSync(path.join(f, 'agenttales.json')));
  assert.match(cli(['dance']).out, /no "dance" command/); assert.equal(cli(['--wat']).code, 1); assert.match(cli(['--version']).out, /^\d+\.\d+\.\d+/);
});
test('small things: sizes, titles and tidy words', () => {
  assert.deepEqual(size(PNG(300, 200)), [300, 200]); assert.equal(size(Buffer.from('nope')), null);
  assert.equal(titleFrom('task-30-web-map-844x390.png'), 'Web map'); assert.equal(titleFrom('0d1c9a7e-1111-2222-3333-444455556666_new_defaced_lamp.png'), 'New defaced lamp'); assert.equal(titleFrom('61.png'), ''); assert.equal(tidy('# T\n\nOne\ntwo.\n\n- `three`'), 'One two.\nthree');
});

test('answers go only to Kangentic itself', async t => {
  const d = room(t), actual = await fake(t), other = await fake(t, { name: 'other' });
  kangentic(d, { url: actual.url }).db.close();
  const { base } = await start(t);
  const index = new DatabaseSync(path.join(d, 'kangentic/index.db'));
  const folder = path.join(d, 'other');
  index.prepare('insert into projects(id,name,path) values(?,?,?)').run('other', 'Other', folder);
  index.close();
  fs.mkdirSync(path.join(folder, '.kangentic'), { recursive: true });
  const file = path.join(folder, '.kangentic/mcp-config.json');
  fs.writeFileSync(file, JSON.stringify({ mcpServers: { kangentic: { url: other.url } } }));
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(file, later, later);
  assert.equal((await answer(base, { card: '4', text: 'Radio' }))[1].state, 'sent');
  assert.equal(other.calls.length, 0);
  assert.equal(actual.calls.length, 1);
});

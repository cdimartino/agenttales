import assert from 'node:assert/strict';
import childProcess, { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import file from '../src/boards/file.js';
import { choices, choicesIn, signOff } from '../src/choices.js';
import { saveConfig, writeJson } from '../src/config.js';
import { git, mainCheckout } from '../src/git.js';
import { serve } from '../src/server.js';
import { collect, keep, load, tidy } from '../src/shipped.js';
import { Watch } from '../src/watch.js';
import { calm } from '../src/words.js';
import { chrome } from '../tools/look.js';
import { changed, protections } from '../tools/without.js';
import { cli, kangentic, room } from './help.js';
import { fakeBd } from './fake-bd.js';

function fixture(dir, name, data = {}) {
  const folder = path.join(dir, name);
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, 'agenttales.json'), JSON.stringify({ name, cards: [
    { id: '1', title: 'Sails', state: 'doing', waiting: { text: 'Which colour?' } }
  ], ...data }));
  return folder;
}

async function boards(...folders) {
  const w = new Watch();
  await w.find({ folders, projects: {}, boards: {} });
  for (const s of w.state.values()) w.read(s);
  return w;
}

async function listen(t, watch, readOnly = false) {
  const server = await serve(watch, { port: 0, readOnly });
  t.after(() => { server.close(); server.closeAllConnections(); });
  return { server, base: 'http://127.0.0.1:' + server.address().port };
}

async function app(t, readOnly) {
  const dir = room(t), watch = await boards(fixture(dir, 'boats')), sent = [];
  const p = watch.state.get('boats').project;
  p.board = { ...p.board, canAnswer: true, async answer(...args) { sent.push(args); return { state: 'sent' }; } };
  const { server, base } = await listen(t, watch, readOnly);
  const { answers } = await (await fetch(base + '/api/projects/boats')).json();
  const headers = { origin: base, 'content-type': 'application/json', 'x-agenttales-key': answers.key };
  const post = (changes = {}, extra = {}) => fetch(base + '/api/answer', {
    method: 'POST', headers: { ...headers, ...extra },
    body: JSON.stringify({ project: 'boats', card: '1', text: 'Red', once: 'press', ...changes })
  });
  return { server, watch, dir, sent, base, post, headers };
}

test('only this computer can connect', async t => {
  room(t);
  // Check before binding, even when the mutation test removes the address.
  const listenOn = http.Server.prototype.listen;
  t.mock.method(http.Server.prototype, 'listen', function (port, address, ready) {
    assert.equal(address, '127.0.0.1');
    return listenOn.call(this, port, address, ready);
  });
  const { server } = await listen(t, new Watch());
  assert.equal(server.address().address, '127.0.0.1');
});

test('a website that points its own name here is refused', async t => {
  const { base } = await app(t);
  for (const host of ['other.test', 'localhost:1', 'other.test:' + new URL(base).port]) {
    const status = await new Promise((resolve, reject) =>
      http.get(base, { headers: { host } }, res => { res.resume(); resolve(res.statusCode); }).on('error', reject));
    assert.equal(status, 403);
  }
});

test("an answer needs the origin, the content type and this run's key, each on its own", async t => {
  const { post, sent, watch, headers } = await app(t);
  const { base } = await listen(t, watch);
  const { answers } = await (await fetch(base + '/api/projects/boats')).json();
  assert.notEqual(answers.key, headers['x-agenttales-key']);
  for (const override of [{ origin: 'null' }, { 'content-type': 'text/plain' }, { 'x-agenttales-key': answers.key }])
    assert.equal((await post({}, override)).status, 403);
  assert.equal(sent.length, 0);
  assert.equal((await post()).status, 200);
});

test('read-only refuses even a valid press', async t => {
  const { post, sent } = await app(t, true);
  assert.equal((await post()).status, 403);
  assert.equal(sent.length, 0);
});

test('only a card that is waiting can receive an answer', async t => {
  const { post, sent } = await app(t);
  assert.equal((await post({ card: 'gone' })).status, 409);
  assert.equal(sent.length, 0);
});

test('twenty-five presses at once send one answer', async t => {
  const { post, sent } = await app(t);
  const replies = await Promise.all(Array.from({ length: 25 }, () => post()));
  assert.ok(replies.every(r => r.status === 200));
  assert.equal(sent.length, 1);
});

test("nothing named in a project's Git settings runs", async t => {
  const d = room(t);
  const plain = (...args) => execFileSync('git', ['-C', d, ...args], { encoding: 'utf8' }).trim();
  plain('init', '-q');
  for (const [key, value] of Object.entries({
    'log.showSignature': 'false', 'core.fsmonitor': 'false', 'core.hooksPath': os.devNull, 'commit.gpgSign': 'false'
  })) {
    const local = value === 'false' ? 'true' : 'project-hooks';
    plain('config', key, local);
    assert.equal(plain('config', key), local);
    assert.equal((await git(d, ['config', key]))?.trim(), value);
  }
  // Check the actual collector and checkout calls too. They use different
  // child-process APIs from look start, and must receive the same settings.
  const direct = t.mock.method(childProcess, 'execFile');
  const sync = t.mock.method(childProcess, 'execFileSync');
  syncBuiltinESMExports();
  t.after(() => { direct.mock.restore(); sync.mock.restore(); syncBuiltinESMExports(); });
  assert.equal(path.normalize(mainCheckout(d)), d);
  const commits = { from: 'a'.repeat(40), to: 'b'.repeat(40) };
  await collect({ key: 'test', path: d }, [{ state: 'done', id: '1', evidence: { commits } }]);
  for (const [fn, arg] of [[direct, '--no-show-signature'], [sync, 'rev-parse']]) {
    const [program, args, options] = fn.mock.calls[0].arguments;
    assert.equal(program, 'git');
    assert.ok(args.includes(arg));
    const { env } = options;
    assert.equal(env.GIT_NO_LAZY_FETCH, '1');
    assert.equal(env.GIT_ALLOW_PROTOCOL, 'none');
    assert.equal(execFileSync('git', ['-C', d, 'config', 'core.fsmonitor'], { env, encoding: 'utf8' }).trim(), 'false');
  }
});

test("a board command's Git runs no program, whatever setting names it", { skip: process.platform === 'win32' }, async t => {
  const { guarded, supervised } = await import('../src/git.js');
  const dir = room(t), marks = path.join(dir, 'marks');
  fs.mkdirSync(marks);
  const env = { ...process.env, HOME: dir, GIT_CONFIG_NOSYSTEM: '1', MARKS: marks };
  const safe = supervised(guarded(env), env.PATH.split(path.delimiter));
  const shapes = [
    'cat-file -t HEAD', 'config --list', 'for-each-ref', 'ls-tree HEAD', 'merge-base HEAD HEAD',
    'remote -v', 'rev-list HEAD', 'rev-parse HEAD', 'var GIT_AUTHOR_IDENT', 'version',
    'worktree list --porcelain -z', 'hook run post-index-change', 'diff HEAD', 'log -p -1',
    'ls-files -m', 'status --porcelain=2', 'hash-object --path=a.md -- a.md', 'add -- a.md',
    'write-tree', 'read-tree HEAD', 'update-index --add a.md', 'update-ref refs/heads/copy HEAD',
    'branch new', 'commit-tree HEAD^{tree} -m test', 'commit --allow-empty -qm test',
    'diff --name-only -z HEAD -- a.md', 'ls-files -s -- .git', 'log -1', 'status --short',
    '-C . rev-parse --git-common-dir', 'symbolic-ref --short HEAD'
  ];
  const script = fs.readFileSync(path.join(safe.env.GIT_EXEC_PATH, 'git'), 'utf8');
  const allowed = [...script.split('case $command in')[1].split('esac')[0].matchAll(/^  ([a-z|-]+)\)/gm)]
    .flatMap(m => m[1].split('|')).filter(c => c !== 'fetch');
  assert.deepEqual(allowed.sort(), [...new Set(shapes.map(s => s.replace(/^-C \. /, '').split(' ')[0]))].sort());
  const run = (cwd, args, environment = env) => spawnSync('git', args, {
    cwd, env: environment, input: '', encoding: 'utf8', timeout: 5000
  });
  function git(cwd, ...args) {
    const r = run(cwd, args);
    assert.equal(r.status, 0, args.join(' ') + ': ' + r.stderr);
    return r.stdout;
  }
  function marker(key) {
    const file = path.join(dir, key);
    fs.writeFileSync(file, '#!/bin/sh\n: > "$MARKS/' + key + '"\ncat\n', { mode: 0o700 });
    return file;
  }
  const repo = path.join(dir, 'base');
  git(dir, 'init', '-q', repo);
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.test');
  fs.writeFileSync(path.join(repo, 'a.md'), 'original');
  git(repo, 'add', 'a.md');
  git(repo, 'commit', '-qm', 'first');
  fs.writeFileSync(path.join(repo, '.git/info/attributes'), '* filter=x diff=x merge=x\n');
  const keys = new Set(['gc.recentObjectsHook', 'filter.x.process', 'lfs.extension.x.clean', 'lfs.customtransfer.x.path']);
  for (const name of git(repo, 'help', '--config').split('\n')) {
    if (!/command|cmd|program|editor|pager|helper|driver|textconv|external|askpass|proxy|clean|smudge|process|fsmonitor|hook|\.path|transfer/i.test(name)) continue;
    const key = name.replace(/<[^>]+>|\*/g, 'x');
    if (['hook.x.event', 'hook.x.enabled', 'commit.cleanup'].includes(key)) continue; // Not program names.
    const option = ['-c', key + '=' + marker(key)];
    if (run(repo, [...option, 'rev-parse', 'HEAD']).status === 0 && run(repo, [...option, 'log', '-1']).status === 0)
      keys.add(key);
  }
  // Each refused setting gets its own copy so one refusal cannot hide another.
  const groups = [[]];
  for (const key of keys) {
    if (/^(hook|filter|lfs)\..*\.(command|clean|smudge|process|path)$/.test(key)) groups.push([key]);
    else groups[0].push(key);
  }
  t.diagnostic(keys.size + ' settings, ' + shapes.length + ' command shapes');
  for (const [i, group] of groups.entries()) {
    const cwd = path.join(dir, 'case-' + i);
    fs.cpSync(repo, cwd, { recursive: true });
    for (const key of group) git(cwd, 'config', key, marker(key));
    if (group.includes('hook.x.command'))
      for (const event of ['pre-commit', 'post-index-change', 'reference-transaction']) git(cwd, 'config', '--add', 'hook.x.event', event);
    fs.copyFileSync(marker('index-hook'), path.join(cwd, '.git/hooks/post-index-change'));
    fs.rmSync(marks, { recursive: true });
    fs.mkdirSync(marks);
    for (const [n, shape] of shapes.entries()) {
      fs.writeFileSync(path.join(cwd, 'a.md'), 'changed-' + n);
      const result = run(cwd, shape.split(' '), safe.env);
      assert.ifError(result.error);
      assert.deepEqual(fs.readdirSync(marks), [], shape);
      const reason = safe.stopped();
      if (!i) assert.equal(result.status, 0, shape + ': ' + result.stderr);
      if (i && ['add -- a.md', 'ls-files -m'].includes(shape)) assert.equal(reason, 'settings', group[0]);
    }
  }
  // Write raw bytes so a broken name survives even under a UTF-8 locale.
  const x = marker('hidden'), odd = {
    'line break': ['[filter "lfs"]\nclean = "git-lfs clean -- %f\\ncommand\\t' + x + '"\n', '* filter=lfs\n'],
    'broken name': ['[filter "\xff"]\nclean = ' + x + '\n', '* filter=\xff\n'],
    'broken hook name': ['[hook "\xff"]\ncommand = ' + x + '\nevent = post-index-change\n', '']
  };
  const missed = [];
  for (const [what, [settings, attributes]] of Object.entries(odd)) {
    const cwd = path.join(dir, what);
    fs.cpSync(repo, cwd, { recursive: true });
    fs.appendFileSync(path.join(cwd, '.git/config'), Buffer.from(settings, 'latin1'));
    fs.writeFileSync(path.join(cwd, '.git/info/attributes'), Buffer.from(attributes, 'latin1'));
    const mark = path.join(marks, 'hidden');
    fs.writeFileSync(path.join(cwd, 'a.md'), 'changed');
    const checked = run(cwd, ['add', 'a.md'], { ...safe.env, LC_ALL: 'en_US.UTF-8' });
    assert.ifError(checked.error);
    const reason = safe.stopped();
    if (fs.existsSync(mark) || reason !== 'settings' || checked.status !== 128) missed.push(what);
    fs.rmSync(mark, { force: true });
    fs.writeFileSync(path.join(cwd, 'a.md'), 'control');
    run(cwd, ['add', 'a.md']);
    // Older Git ignores hook.*.command. Still require our guard to refuse it above.
    if (what === 'broken hook name' && !keys.has('hook.x.command')) {
      assert.ok(!fs.existsSync(mark));
      t.diagnostic('Git does not advertise configurable hooks. Plain Git hook controls unavailable.');
      continue;
    }
    assert.ok(fs.existsSync(mark), 'plain Git control: ' + what);
    fs.unlinkSync(mark);
  }
  assert.deepEqual(missed, []);
  for (const command of ['fetch', 'gc', 'worktree add new', '-C . gc', '-C . rev-parse HEAD',
    'symbolic-ref --short OTHER', '-c alias.x=!true x', 'unknown']) {
    assert.notEqual(run(repo, command.split(' '), safe.env).status, 0, command);
    assert.equal(safe.stopped(), command === 'fetch' ? '' : 'command');
  }
  // Controls run only in the temporary repository and just leave empty files.
  for (const [key, args] of [
    ['core.fsmonitor', ['status']], ['filter.x.clean', ['add', 'a.md']],
    ['diff.x.textconv', ['diff']], ['diff.external', ['diff']],
    ['hook.x.command', ['branch', 'control']]
  ]) {
    if (key === 'hook.x.command' && !keys.has(key)) continue;
    fs.writeFileSync(path.join(repo, 'a.md'), key);
    const options = key === 'hook.x.command' ? ['-c', 'hook.x.event=reference-transaction'] : [];
    run(repo, [...options, '-c', key + '=' + marker(key), ...args]);
    assert.ok(fs.existsSync(path.join(marks, key)), key);
  }
});

test('a repository hidden in a folder runs nothing', async t => {
  const d = room(t);
  execFileSync('git', ['init', '-q', '--bare', d]);
  assert.equal(await git(d, ['rev-parse', '--git-dir']), null);
});

test('a pipe, a device or a huge file cannot hold up the other boards', t => {
  const d = room(t), name = path.join(d, 'agenttales.json');
  function refused() {
    const check = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import board from './src/boards/file.js';
      import assert from 'node:assert/strict';
      assert.throws(() => board.read({path: process.argv[1]}), /can’t be read/);
    `, d], { timeout: 5000 });
    assert.equal(check.status, 0, check.error?.message || String(check.stderr));
  }
  fs.writeFileSync(name, '{"cards":[]}');
  fs.truncateSync(name, 20000001);
  refused();
  if (process.platform !== 'win32') {
    fs.unlinkSync(name);
    fs.symlinkSync(os.devNull, name);
    refused();
    fs.unlinkSync(name);
    execFileSync('mkfifo', [name]);
    refused();
  }
});

test('pictures and words behind a link out of the project stay out', t => {
  const dir = room(t), f = fixture(dir, 'boats', { cards: [{ state: 'done', pictures:
    ['out/image.png', 'out/what-was-shipped.md', 'absent.png', 'safe.png'] }] });
  for (const name of ['image.png', 'what-was-shipped.md']) fs.writeFileSync(path.join(dir, name), 'outside');
  fs.writeFileSync(path.join(f, 'safe.png'), 'inside');
  fs.symlinkSync(dir, path.join(f, 'out'), 'junction');
  assert.deepEqual(file.read({ path: f }).cards[0].evidence.files.map(x => path.basename(x.file)), ['safe.png']);
});

test('a cached board picks up a late picture but skips a late link outside', async t => {
  const dir = room(t), folder = fixture(dir, 'boats', { cards: [{
    id: '1', title: 'New sail', state: 'done', finishedAt: new Date().toISOString(),
    pictures: ['out/other.png', 'out/what-was-shipped.md', { file: 'sails.png', title: 'Sails' }]
  }] });
  const watch = await boards(folder), state = watch.state.get('boats');
  await watch.ship();
  const piece = () => watch.page(state).shipped[0];
  assert.deepEqual(piece().media, []);
  const image = 'examples/stockwell/pictures/sales-by-hour.png';
  fs.copyFileSync(image, path.join(dir, 'other.png'));
  fs.writeFileSync(path.join(dir, 'what-was-shipped.md'), 'outside');
  fs.symlinkSync(dir, path.join(folder, 'out'), 'junction');
  fs.copyFileSync(image, path.join(folder, 'sails.png'));
  // Allow the collector's ten-minute retry without changing the board file.
  const later = Date.now() + 11 * 60000;
  t.mock.method(Date, 'now', () => later);
  watch.read(state);
  await watch.ship();
  assert.deepEqual(piece().media.map(m => m.title), ['Sails']);
  assert.equal(piece().text, '');
});

test('a picture with impossible dimensions is not kept', async t => {
  const d = room(t), bytes = Buffer.alloc(510000);
  bytes.write('GIF89a');
  for (const offset of [6,8]) bytes.writeUInt16LE(60000, offset);
  assert.equal(keep('p', '1', 'large.gif', bytes), null);
  const f = path.join(d, 'large.gif');
  fs.writeFileSync(f, bytes);
  await collect({ key: 'p', path: d }, [{ state: 'done', id: '1', evidence: { files: [{ file: f, title: 'Large' }] } }]);
  assert.ok(!load('p')['1']?.media.length);
});

test('copies and answers are readable only by their owner', { skip: process.platform === 'win32' }, t => {
  const dir = path.join(room(t), 'home');
  const was = process.umask(0o022);
  try {
    writeJson(path.join(dir, 'answers.json'), []);
    const image = keep('p', '1', 'a.png', Buffer.from('image'));
    for (const name of ['', 'answers.json', 'shipped', 'shipped/p', 'shipped/p/' + image.file])
      assert.equal(fs.statSync(path.join(dir, name)).mode & 0o077, 0, name);
  } finally { process.umask(was); }
});

test('one hostile board cannot hide or break the others', async t => {
  const dir = room(t), wrong = { toString: 1 }, long = 'x'.repeat(110000);
  const links = [wrong, { label: 'bad', url: 'data:,x' }, { label: 'ok', url: 'https://example.test/' }];
  const bad = fixture(dir, 'odd', { about: wrong, links, steps: [wrong], cards: [
    { id: '\ud800x', title: long, state: 'doing', step: [], group: wrong, startedAt: wrong, links,
      waiting: { text: long, detail: wrong, links } }
  ] });
  const deep = fixture(dir, 'deep');
  fs.writeFileSync(path.join(deep, 'agenttales.json'), '{"cards":[],"about":' + '['.repeat(20000) + ']'.repeat(20000) + '}');
  const watch = await boards(bad, deep, fixture(dir, 'boats'));
  const s = watch.state.get('odd');
  assert.equal(s.project.about, '');
  assert.equal(watch.state.get('deep').project.about, '');
  assert.deepEqual(s.board.steps, []);
  const c = s.board.cards[0];
  for (const value of [c.group, c.step, c.startedAt, c.waiting.detail]) assert.equal(value, '');
  for (const list of [s.project.links, c.links, c.waiting.links]) assert.deepEqual(list, [links[2]]);
  const { base } = await listen(t, watch);
  const { projects } = await (await fetch(base + '/api/projects')).json();
  assert.equal(projects.find(p => p.slug === 'boats').asks.length, 1);
  const [ask] = projects.find(p => p.slug === 'odd').asks;
  assert.equal(ask.id, '\ufffdx');
  assert.ok(ask.title.length <= 301 && ask.text.length <= 2001);
  const page = await (await fetch(base + '/api/projects/odd')).json();
  assert.ok(page.answers.readOnly && page.cards[0].title.length <= 100001);
});

test('long runs of spaces and words cannot stall the page', () => {
  const start = performance.now();
  tidy('\n'.repeat(60000));
  choicesIn('Choices:\n- Blue' + ' '.repeat(60000) + 'sails\n- Red');
  signOff('move sign '.repeat(10000), []);
  assert.ok(performance.now() - start < 1000);
});

test('words cannot be shown in reverse', () => {
  for (const c of '\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069') {
    assert.equal(calm('A' + c + 'B'), 'AB');
    assert.deepEqual(choices(['A' + c + 'B', 'Red']), []);
  }
  assert.equal(calm('\u200e\u200f\u061c'), '\u200e\u200f\u061c');
});

test('hostile names cannot control the terminal', t => {
  const d = room(t), name = 'Boats\x1b\u009b\u202e', title = 'Blue\nFake row\x07';
  const folder = fixture(d, 'boats', { name, cards: [{ id: '1', title, state: 'doing', waiting: 'Which?' }] });
  for (const args of [['add', folder], ['status'], ['status', '--json'], ['doctor', '--port', '0'], ['look', 'list'], ['look', 'start', 'boats'], ['remove', 'boats']]) {
    const { code, out } = cli(args);
    assert.equal(code, 0, args[0]);
    assert.doesNotMatch(out, /[\x07\x1b\u009b\u202e]/);
    if (args[1] === '--json') {
      const [p] = JSON.parse(out).projects;
      assert.equal(p.name, name);
      assert.equal(p.you, title);
    } else assert.doesNotMatch(out, /\nFake row/);
  }
});

function get(base, route, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get(base, { path: route, headers }, res => {
      res.resume();
      res.on('end', () => resolve(res));
    }).on('error', reject);
  });
}

test('other websites can neither load nor read anything', async t => {
  const { base, dir } = await app(t);
  const look = path.join(dir, 'home/looks/boats');
  fs.mkdirSync(look, { recursive: true });
  fs.writeFileSync(path.join(look, 'look.json'), '{"mark":"dot.svg"}');
  fs.writeFileSync(path.join(look, 'dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');
  const image = '/shipped/p/' + keep('p', '1', 'x.png', Buffer.from('x')).file;
  for (const route of ['/', '/p/boats', '/app.js', '/api/projects', '/icon.svg', '/look/boats/dot.svg', image, '/missing']) {
    const { headers: h, statusCode } = await get(base, route);
    assert.equal(statusCode, route === '/missing' ? 404 : 200, route);
    assert.equal(h['access-control-allow-origin'], undefined);
    assert.equal(h['cross-origin-resource-policy'], 'same-origin');
    assert.equal(h['cross-origin-opener-policy'], 'same-origin');
    assert.equal(h['x-dns-prefetch-control'], 'off');
    assert.equal(h['x-content-type-options'], 'nosniff');
    assert.equal(h['x-frame-options'], 'DENY');
    assert.equal(h['referrer-policy'], 'no-referrer');
    assert.match(h['content-security-policy'], /default-src 'none'/);
    if (route.startsWith('/look/')) assert.match(h['content-security-policy'], /sandbox/);
    else assert.match(h['content-security-policy'], /script-src 'self';/);
    for (const site of ['same-site', 'cross-site']) {
      const foreign = { 'sec-fetch-site': site };
      assert.equal((await get(base, route, foreign)).statusCode, 403);
      const top = { ...foreign, 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate' };
      assert.equal((await get(base, route, top)).statusCode, ['/', '/p/boats'].includes(route) ? 200 : 403);
    }
  }
});

test('addresses that climb, hide or break are not found', async t => {
  const { base, dir } = await app(t);
  fs.copyFileSync('examples/stockwell/pictures/sales-by-hour.png', path.join(dir, 'outside.png'));
  const errors = t.mock.method(console, 'error', () => {});
  for (const route of ['/shipped/%/x', '/shipped/%2e%2e/answers.json', '/shipped/p/%2f.png',
    '/shipped/p/%2f..%2f..%2f..%2foutside.png', '/shipped/p%2f..%2f..%2f../outside.png',
    '/look/boats/../dot.svg', '/looks/data.js', '/../package.json', '/.git/config'])
    assert.equal((await get(base, route)).statusCode, 404, route);
  assert.equal(errors.mock.callCount(), 0);
});

test('a forged card, project or type of value sends nothing', async t => {
  const { post, sent } = await app(t);
  for (const changes of [{ card: 1 }, { project: ['boats'] }, { text: { toString: 1 } }, { once: {} }, { project: 'missing' }])
    assert.equal((await post(changes)).status, 400);
  assert.equal((await post({ text: 'x'.repeat(62000) }, { origin: 'null' })).status, 403);
  assert.equal(sent.length, 0);
});

test('a finished film swapped for another file is not served', async t => {
  const { base, dir } = await app(t);
  const { file } = keep('p', '1', 'x.mp4', Buffer.from('film'));
  const full = path.join(dir, 'home/shipped/p', file);
  const stat = fs.lstatSync, at = 1700000000;
  for (const [bytes, time] of [['replacement', at], ['reel', at + 60]]) {
    fs.writeFileSync(full, 'film');
    fs.utimesSync(full, at, at);
    let swapped = false;
    const lookup = t.mock.method(fs, 'lstatSync', (name, ...args) => {
      const result = stat(name, ...args);
      if (name === full && !swapped) {
        swapped = true;
        fs.writeFileSync(full, bytes);
        fs.utimesSync(full, time, time);
      }
      return result;
    });
    assert.equal((await get(base, '/shipped/p/' + file)).statusCode, 404, bytes);
    assert.ok(swapped);
    lookup.mock.restore();
  }
});

test('dropped downloads, long bodies and two thousand requests leave the page answering', async t => {
  const { base, post } = await app(t);
  assert.equal((await post({ text: 'x'.repeat(61000) })).status, 413);
  const { file } = keep('p', '1', 'x.mp4', Buffer.alloc(2e6));
  const url = base + '/shipped/p/' + file;
  const count = () => process.platform === 'win32' ? 0 : fs.readdirSync(process.platform === 'linux' ? '/proc/self/fd' : '/dev/fd').length;
  const before = count();
  for (let i = 0; i < 30; i++) await new Promise((resolve, reject) => {
    http.get(url, res => { res.destroy(); resolve(); }).on('error', reject);
  });
  for (let n = 0; n < 100; n++) {
    const results = await Promise.all(Array.from({ length: 20 }, () => get(base, '/icon.svg')));
    assert.ok(results.every(r => r.statusCode === 200));
  }
  http.globalAgent.destroy();
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(count() <= before + 3, 'file descriptors returned to baseline');
  assert.equal((await get(base, '/api/projects')).statusCode, 200);
});

async function browser(t) {
  const b = await chrome();
  t.after(() => b.close());
  return b;
}

async function local(t, handle) {
  const server = http.createServer(handle);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  return 'http://127.0.0.1:' + server.address().port;
}

const ready = p => p.until("document.querySelector('#live')?.textContent.startsWith('Up to date')", 5000);
test('Chrome: hostile words in every field stay words on every page', async t => {
  const b = await browser(t), d = room(t), seen = [];
  const outside = await local(t, (req,res) => { seen.push(req.url); res.end(); });
  const words = 'Kite “\ud800” __proto__ <img src="' + outside + '/test" onerror="window.ran=1"><script>window.ran=1</script>';
  const links = ['javascript:void(0)', 'data:,hello', outside].map(url => ({ label: words, url }));
  const folder = fixture(d, 'boats', { name: 'Boats', about: words, links, steps: [words], cards: [
    { title: words, id: '__proto__', group: words, step: words, state: 'doing', links,
      waiting: { text: words, detail: words + ' detail', links, act: words } },
    { title: words, id: '2', state: 'done', summary: words, pictures: [{ file: 'chart.png', title: words }] }
  ] });
  fs.copyFileSync('examples/stockwell/pictures/sales-by-hour.png', path.join(folder, 'chart.png'));
  fs.mkdirSync(path.join(folder, '.agenttales/look'), { recursive: true });
  fs.writeFileSync(path.join(folder, '.agenttales/look/look.json'), JSON.stringify({ name: words, about: words }));
  writeJson(path.join(d, 'home/answers.json'), [{ project: 'boats', card: 'old', text: words, title: words, say: words, at: new Date().toISOString() }]);
  const w = await boards(folder);
  await w.ship();
  const { base } = await listen(t, w);
  async function check(p) {
    assert.ok(await p.eval("document.body.textContent.includes('<img src=')"));
    assert.equal(await p.eval(`!!window.ran || !!document.querySelector('script:not([src]),iframe,[onerror],[onload]') ||
      [...document.links].some(a => !['http:', 'https:'].includes(a.protocol))`), false);
  }
  for (const route of ['/', '/p/boats']) {
    const p = await b.open(base + route);
    await ready(p);
    await check(p);
    if (route !== '/') {
      await p.eval("document.querySelector('[data-shipped]').click()");
      await p.until("document.querySelector('dialog[open]')?.textContent.includes('Kite')", 3000);
      await check(p);
    }
    await p.close();
  }
  assert.deepEqual(seen, []);
});

test("Chrome: one hostile board cannot hide another's question", async t => {
  const b = await browser(t), d = room(t);
  const bad = fixture(d, 'odd', { about: { toString: 1 }, cards: [
    { state: 'doing', title: 'Odd', id: '\ud800x', waiting: 'Why?' }] });
  const { base } = await listen(t, await boards(bad, fixture(d, 'boats')));
  const p = await b.open(base + '/');
  await ready(p);
  assert.equal(await p.eval("document.querySelector('#you a[href^=\"/p/boats#\"]')?.textContent"), 'Sails');
});

test('Chrome: another website gets no picture, script, words, frame or answer', async t => {
  const b = await browser(t), { server, base, sent } = await app(t);
  const replies = new Map();
  server.on('request', (req, res) => res.on('finish', () => replies.set(req.url, res.statusCode)));
  const other = await local(t, (_, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<img src="${base}/icon.svg"><script src="${base}/app.js" onload="window.loaded=true"></script>
      <iframe src="${base}/" name="target"></iframe>
      <form action="${base}/api/answer" target="target" method="post"><input name="text" value="Blue"></form>
      <script>fetch('${base}/api/projects').then(r=>r.text()).then(s=>window.words=s).catch(()=>window.refused=true);
      onload=()=>{document.querySelector('iframe').onload=()=>window.submitted=true;document.forms[0].submit();window.finished=true}</script>`);
  });
  const p = await b.open(other);
  await p.until('window.finished && (window.refused || window.words)', 5000);
  assert.ok(await p.eval('window.refused && !window.loaded && !document.images[0].naturalWidth'));
  await p.until('window.submitted', 5000);
  for (const route of ['/icon.svg','/app.js','/','/api/projects','/api/answer']) assert.equal(replies.get(route),403,route);
  assert.equal(sent.length, 0);
});

test('Chrome: a picture that is really a page is never run', async t => {
  const b = await browser(t), { base } = await app(t);
  const { file } = keep('p','1','x.png',Buffer.from('<script>window.ran=1</script>'));
  const p = await b.open(base + '/shipped/p/' + file);
  await p.until("location.pathname.startsWith('/shipped/') && document.readyState === 'complete'", 5000);
  assert.equal(await p.eval('document.contentType'), 'image/png');
  assert.equal(await p.eval('!!window.ran'), false);
});

test('a Windows bd fixture passes literal arguments to one child, including in a CLI subprocess', async t => {
  const bin = room(t), args = ['--readonly', '--', 'two words & "quotes"', 'x\\'];
  const fixture = fakeBd(bin, 'console.log(JSON.stringify(process.argv.slice(2)))', true);
  t.after(fixture.restore);
  const program = path.join(bin, 'bd.exe');
  const pending = childProcess.execFile(program, args);
  await fixture.idle();
  assert.equal(pending.exitCode, 0, 'let the fixture release its working directory before cleanup');
  const out = await new Promise((resolve, reject) => childProcess.execFile(program, args,
    (err, text) => err ? reject(err) : resolve(text)));
  assert.deepEqual(JSON.parse(out), args);
  const source = 'require("node:child_process").execFile(process.argv[1], process.argv.slice(2), ' +
    '(err, text) => { if (err) throw err; process.stdout.write(text) })';
  const child = execFileSync(process.execPath, ['-e', source, program, ...args], { env: fixture.env() });
  assert.deepEqual(JSON.parse(child), args);
});

test('every kind of board is left exactly as it was', async t => {
  const d = room(t), { db, repo } = kangentic(d);
  db.close();
  const add = (name, file, data) => {
    const dir = path.join(d, name);
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), data);
    return dir;
  };
  const folders = [
    fixture(d, 'boats'),
    add('notes', 'backlog/tasks/task-1.md', '---\nid: TASK-1\ntitle: Kite\nstatus: Done\n---\n'),
    add('lake', '.taskmaster/tasks/tasks.json', '{"tasks":[]}'),
    add('home/github/paper/gulls', 'board.json', JSON.stringify({ v: 1, looked: new Date().toISOString(), items: [], next: Date.now() + 600000 })),
    add('sails', '.beads/metadata.json', '{"dolt_mode":"embedded"}')
  ];
  const bin = path.join(d, 'bin');
  fs.mkdirSync(bin);
  const bd = fakeBd(bin, 'console.log("[]")');
  t.after(bd.restore);
  const old = process.env.PATH;
  t.after(() => { process.env.PATH = old; });
  process.env.PATH = bin + path.delimiter + old;
  saveConfig({ folders, projects: {} });
  const snapshot = () => [...folders, repo, path.join(d, 'kangentic')].map(root =>
    fs.readdirSync(root, { recursive: true }).sort().map(name => {
      const f = path.join(root,name), s = fs.lstatSync(f);
      return [name, s.mode, s.mtimeMs, s.isFile() ? createHash('sha256').update(fs.readFileSync(f)).digest('hex') : null];
    }));
  const before = snapshot();
  const w = await boards(...folders);
  assert.equal(w.state.size, 6);
  for (const s of w.state.values()) assert.equal(s.problem, null);
  await w.ship();
  const { base } = await listen(t, w);
  for (const slug of w.state.keys()) assert.equal((await get(base, '/api/projects/' + slug)).statusCode, 200);
  for (const args of [['status'], ['doctor','--port','0']]) {
    const result = cli(args, { env: bd.env() });
    assert.equal(result.code, 0, result.out);
  }
  assert.deepEqual(snapshot(), before);
});

test('every promise names a test that is there and a protection that can be taken away', () => {
  const rows = fs.readFileSync('SECURITY.md', 'utf8').split('\n').filter(line => /^\| /.test(line) && !line.startsWith('| Promise |'));
  assert.ok(rows.length > 0);
  for (const row of rows) {
    const links = [...row.matchAll(/\[([^\]]+)\]\(([^)]+\.js)\)/g)];
    assert.ok(links.length, row);
    for (const [, name, file] of links) {
      assert.ok(protections.some(p => p.test === file && p.name === name), row);
      assert.ok(fs.readFileSync(file, 'utf8').includes(name), name);
    }
  }
  for (const p of protections) {
    assert.ok(rows.some(row => row.includes('[' + p.name + '](' + p.test + ')')), p.what);
    changed(p);
  }
});

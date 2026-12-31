import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { saveConfig } from '../../src/config.js';
import { serve } from '../../src/server.js';
import { load } from '../../src/shipped.js';
import { Watch } from '../../src/watch.js';
import { PNG, room } from '../help.js';

const root = path.resolve(import.meta.dirname, '../..');
function copy(dir) {
  for (const file of ['src', 'package.json']) fs.cpSync(path.join(root, file), path.join(dir, file), { recursive: true });
  const folder = path.join(dir, 'src/boards');
  return {
    put: (name, code) => fs.writeFileSync(path.join(folder, name), code),
    open: () => import(pathToFileURL(path.join(folder, 'index.js'))),
  };
}

const sample = (id, extra = '') => `export default {
  id: '${id}', name: '${id}', stamp() {}, read() {},
  find: () => [{ key: '${id}:1', name: 'Waves', path: null }], ${extra}
}`;

test('a file adds a board, keeping existing addresses in board order', async t => {
  const dir = room(t), { put, open } = copy(dir);
  put('tidy.js', sample('tidy', 'detects: () => true'));
  const { boards, findProjects, boardFor } = await open();
  assert.equal(boardFor(dir)?.id, 'tidy');
  const order = boards.map(b => b.id).filter(id => ['kangentic', 'backlog', 'tidy', 'file'].includes(id));
  assert.deepEqual(order, ['kangentic', 'backlog', 'tidy', 'file']);
  fs.mkdirSync(path.join(dir, 'backlog/tasks'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'backlog/config.yml'), 'project_name: Waves');
  fs.writeFileSync(path.join(dir, 'agenttales.json'), '{"name":"Waves","cards":[]}');
  const { projects } = await findProjects({ folders: [dir], projects: {} });
  assert.deepEqual(projects.map(p => [p.board.id, p.slug]), [['backlog', 'waves'], ['tidy', 'waves-2'], ['file', 'waves-3']]);
});

test('one missing, broken or late board leaves the others usable', async t => {
  const dir = room(t), { put, open } = copy(dir);
  put('broken.js', 'export {');
  put('empty.js', '');
  put('missing.js', 'export default {id:"missing",name:"Missing",find(){},stamp(){}}');
  put('throws.js', sample('throws', 'find() { throw Error("Unavailable") }, detects() { throw Error() }'));
  put('late.js', sample('late', 'find: () => new Promise(() => {})'));
  put('nonsense.js', sample('nonsense', 'find: () => [{}]'));
  put('tidy.js', sample('tidy', 'detects: () => true'));
  put('twice.js', sample('tidy'));
  const { findProjects, boardFor } = await open();
  const { projects, problems } = await findProjects({ folders: [], projects: {} }, { wait: 50 });
  assert.deepEqual(projects.map(p => p.key), ['tidy:1']);
  assert.equal(boardFor(dir).id, 'tidy');
  const errors = Object.fromEntries(problems.map(x => [x.board, x.problem]));
  assert.deepEqual(Object.keys(errors).sort(), ['broken.js', 'empty.js', 'late', 'missing.js', 'nonsense', 'throws', 'twice.js']);
  assert.match(errors['missing.js'], /has no read\(\).*docs\/boards.md/);
  assert.equal(errors.late, 'It took too long to answer');
});

test('a bad project entry leaves its neighbours on the same board visible', async t => {
  const { put, open } = copy(room(t));
  put('tidy.js', sample('tidy', `find: () => [
    { key: 'tidy:1', name: ' ', path: null },
    { key: 'tidy:2', name: 'Boats', path: null },
  ]`));
  const { projects, problems } = await (await open()).findProjects({ folders: [], projects: {} });
  assert.deepEqual(projects.map(p => p.name), ['Boats']);
  assert.equal(problems[0].board, 'tidy');
  assert.match(problems[0].problem, /project 1.*name/i);
});

test('a bad card does not stop the next project’s pictures', async t => {
  const file = path.join(room(t), 'boat.png'), log = [], w = new Watch(line => log.push(line));
  fs.writeFileSync(file, PNG(800, 600));
  w.state.set('bad', { project: { key: 'bad', name: 'Bad' }, board: { cards: [null] } });
  w.state.set('ok', { project: { key: 'ok' }, board: { cards: [{ state: 'done', id: '1', evidence: { files: [{ file }] } }] } });
  await w.ship();
  assert.equal(load('ok')[1]?.media.length, 1);
  assert.match(log[0], /^Bad: /);
});

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mistakes } from './shared.js';

test('every board runs the shared tests', () => {
  for (const file of fs.readdirSync(path.join(root, 'src/boards'), { withFileTypes: true })) {
    if (!file.isFile() || file.name === 'index.js' || !/^[\w-]+\.js$/.test(file.name)) continue;
    const suite = 'test/boards/' + file.name.replace(/\.js$/, '.test.js');
    const full = path.join(root, suite);
    assert.ok(fs.existsSync(full), `src/boards/${file.name} has no tests. Make ${suite} as docs/boards.md shows.`);
    const code = fs.readFileSync(full, 'utf8');
    assert.match(code, /from ['"]\.\/shared\.js['"]/, `Import shared from ./shared.js in ${suite}`);
    assert.match(code, /\bshared\s*\(/, `Call shared(board, made) in ${suite}`);
  }
});

const testBoard = `import fs from 'node:fs';
import path from 'node:path';
const file = p => path.join(p.path, 'count');
export default {
  id: 'tiny', name: 'Tiny',
  find: c => c.folders.map(path => ({ key: 'tiny:' + path, path, name: 'Rain' })),
  stamp: p => fs.existsSync(file(p)) ? fs.readFileSync(file(p), 'utf8') : '',
  read(p) {
    const n = Number(this.stamp(p));
    if (!fs.existsSync(file(p)) || isNaN(n)) throw Error('Check the count file');
    return { steps: ['Build'], ideas: 0, cards: Array.from({ length: n }, (_, i) => ({
      id: String(i), title: 'Rain', state: ['doing', 'todo', 'done'][i % 3], working: false,
      step: 'Build', group: '', summary: '', waiting: null, links: [], evidence: { files: [] },
    })) };
  },
}`;
const suite = `import fs from 'node:fs';
import path from 'node:path';
import board from '../../src/boards/tiny.js';
import { shared } from './shared.js';
const fill = (dir, n) => fs.writeFileSync(path.join(dir, 'count'), String(n));
shared(board, {
  empty: dir => fill(dir, 0), usual: dir => fill(dir, 3), huge: fill,
  change: dir => fill(dir, 4), broken: dir => fill(dir, 'bad'),
}, { readMs: 3000 });`;

test('the home list and status keep the good project when another reader skips a row', async t => {
  const dir = room(t), { put } = copy(dir);
  for (const name of ['bin', 'web']) fs.cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
  put('tiny.js', testBoard.replace('(_, i) => ({', '(_, i) => i === 1 ? undefined : ({'));
  fs.mkdirSync(path.join(dir, 'backlog/tasks'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'backlog/config.yml'), 'project_name: Boats');
  fs.writeFileSync(path.join(dir, 'backlog/tasks/1.md'), '---\nid: TASK-1\ntitle: Hull\nstatus: Done\n---\n');
  const count = path.join(dir, 'count');
  fs.writeFileSync(count, '2');
  saveConfig({ folders: [dir] });
  const { Watch } = await import(pathToFileURL(path.join(dir, 'src/watch.js')));
  const w = new Watch();
  await w.find();
  for (const s of w.state.values()) w.read(s);
  const server = await serve(w, { port: 0, readOnly: true });
  t.after(() => server.close());
  async function list() {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/projects');
    assert.equal(r.status, 200);
    const { projects } = await r.json();
    assert.deepEqual(projects.map(p => p.name), ['Boats', 'Rain']);
    assert.equal(projects[0].done, 1);
    assert.equal(projects[0].problem, null);
    return projects[1];
  }
  const status = await promisify(execFile)(process.execPath, ['bin/agenttales.js', 'status'], { cwd: dir }).catch(e => e);
  assert.equal(status.code, 1);
  assert.match(status.stdout, /Boats: 1 of 1 done/);
  assert.match(status.stdout, /Rain: .*card 2/i);
  assert.match((await list()).problem, /card 2/i);
  const s = w.state.get('rain');
  fs.writeFileSync(count, '1');
  w.read(s);
  assert.equal((await list()).problem, null);
  fs.writeFileSync(count, '2');
  w.read(s);
  const bad = await list();
  assert.match(bad.problem, /card 2/i);
  assert.equal(bad.total, 1);
  assert.equal(w.page(s).cards[0].title, 'Rain');
});

test('failed reads leave the last good copy intact and retry even with the same stamp', async t => {
  const good = { steps: [], ideas: 0, cards: [] };
  for (const [name, method, fail] of [
    ['cards is an object', 'read', () => ({ ...good, cards: {} })],
    ['a hole in the list', 'read', () => ({ ...good, cards: Array(1) })],
    ['a title that cannot be sent as JSON', 'read', () => ({ ...good, cards: [{ title: 2n }] })],
    ['throw null', 'read', () => { throw null; }],
    ['read rejects', 'read', () => Promise.reject(Error('Unavailable'))],
    ['stamp rejects', 'stamp', () => Promise.reject(Error('Unavailable'))],
  ]) await t.test(name, () => {
    const w = new Watch(), board = { name: 'Tiny', stamp: () => 'next', read: () => good };
    const s = { project: { name: 'Rain', board }, stamp: 'old', board: good };
    board[method] = fail;
    w.read(s);
    assert.match(s.problem, /Tiny/);
    assert.equal(s.board, good);
    assert.equal(s.stamp, 'old');
    board.stamp = () => 'old';
    board.read = () => ({ ...good, ideas: 1 });
    w.read(s);
    assert.equal(s.problem, null);
    assert.equal(s.board.ideas, 1);
  });
});

test('a new board passes, then each mistake fails with a repair', async t => {
  const dir = room(t);
  async function run(name, code, tests, expected) {
    const folder = path.join(dir, name);
    fs.mkdirSync(folder);
    const { put } = copy(folder);
    for (const file of ['test/help.js', 'test/boards/shared.js']) fs.cpSync(path.join(root, file), path.join(folder, file));
    put('tiny.js', code);
    fs.writeFileSync(path.join(folder, 'test/boards/tiny.test.js'), tests);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const r = await promisify(execFile)(process.execPath, ['--test', '--test-reporter=spec', 'test/boards/tiny.test.js'],
      { cwd: folder, env, maxBuffer: 2 ** 22 }).catch(e => e);
    assert.equal(r.code ?? 0, expected ? 1 : 0, (r.stderr + r.stdout).slice(-1500));
    assert.ok(r.stdout.includes(expected || 'Tiny: cards'), r.stdout.slice(-3000));
  }
  await run('good', testBoard, suite);
  const cases = [
    ['state', "'done'", "'finished'", 'Card 3 (“Rain”): state is “finished”. Use done, doing, todo or planned.'],
    ['ids', 'String(i)', "'1'", 'Card 2 (“Rain”): id is “1”. Give each card a different id.'],
    ['promise', 'read(p)', 'async read(p)', 'read() gave a promise. It must give the board at once. See “When the tool is slow” in docs/boards.md.'],
    ['stamp', 'stamp: p =>', "stamp: p => '3', other: p =>", 'stamp() stayed the same. Change it when a card changes.'],
    ['write', 'read(p) {', "read(p) { fs.writeFileSync(path.join(p.path, 'other'), 'x');", 'Reading changed project files. Open them read only.'],
    ['raw', 'Check the count file', 'Unexpected end of JSON input', 'Got “Unexpected end of JSON input”. Say what is wrong and what the person can do, in one line without a final full stop.'],
    ['hidden', "throw Error('Check the count file')", 'return { cards: [] }', 'read() hid a broken board. Throw an Error explaining what went wrong.'],
    ['link', 'links: []', "links: [{ label: 'Go', url: 'javascript:go' }]", 'Card 1 (“Rain”): url is “javascript:go”. Use an http or https link.'],
    ['slow', 'read(p) {', 'read(p) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4);', 'read() took too long. Keep it under 1 ms for 5,000 cards.'],
  ];
  while (cases.length) await Promise.all(cases.splice(0, 4).map(([name, before, after, why]) =>
    run(name, testBoard.replace(before, after), name === 'slow' ? suite.replace('3000', '1') : suite, why)));
});

test('report every wrong field together', () => {
  const errors = mistakes({ name: 'Tiny' }, { name: 'P' }, {
    steps: [0], ideas: 'none', cards: [null, {
      id: '', title: ' ', state: 'doing', step: 'Missing', working: 1, group: [], summary: false,
      startedAt: 'bad', finishedAt: 'bad', waiting: null, links: [{}], evidence: { files: [{ file: 'x' }] },
    }, { state: 'done', waiting: { since: 'bad', act: 'Approve', choices: [{}] } }],
  });
  for (const key of ['steps', 'ideas', 'id', 'title', 'step', 'working', 'group', 'summary', 'startedAt', 'finishedAt',
    'label', 'url', 'files', 'since', 'waiting', 'choices']) assert.ok(errors.some(e => e.includes(': ' + key + ' is')), key);
  for (const repair of ['Give a card object', 'Choose a name in steps', 'Leave out choices', 'Use null while working', 'a question with text'])
    assert.ok(errors.some(e => e.includes(repair)), repair);
  assert.ok(mistakes({}, {}, {}).some(e => e.includes('list of cards')));
});

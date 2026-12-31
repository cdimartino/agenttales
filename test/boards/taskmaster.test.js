import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { promisify } from 'node:util';
import board from '../../src/boards/taskmaster.js';
import { saveConfig } from '../../src/config.js';
import { serve } from '../../src/server.js';
import { Watch } from '../../src/watch.js';
import { room } from '../help.js';
import { shared } from './shared.js';

const config = dir => path.join(dir, '.taskmaster', 'config.json');
const file = dir => path.join(dir, '.taskmaster', 'tasks', 'tasks.json');
function empty(dir) {
  fs.mkdirSync(path.dirname(file(dir)), { recursive: true });
  fs.writeFileSync(config(dir), JSON.stringify({ global: { projectName: 'Taskmaster' } }));
}
function write(dir, data) {
  // Task Master replaces the file, even when the new status is the same length.
  fs.mkdirSync(path.dirname(file(dir)), { recursive: true });
  fs.writeFileSync(file(dir) + '.tmp', JSON.stringify(data));
  fs.renameSync(file(dir) + '.tmp', file(dir));
}
const task = (id, title, status, subtasks) => ({ id, title, status, subtasks });
const usual = (dir, status = 'pending') => write(dir, {
  master: { tasks: [task(1, 'Sail', 'in-progress', [task(1, 'Cut', 'done'), task(2, 'Hoist', status)]),
    task(2, 'Hull', 'review'), task(3, 'Rudder', 'deferred'), task(4, 'Anchor', 'cancelled')] },
  race: { tasks: [task(1, 'Start line', 'blocked')] },
});

shared(board, {
  empty, usual, change: dir => usual(dir, 'blocked'),
  huge(dir, count) {
    const tasks = [];
    for (let i = 0; i < count; i += 2)
      tasks.push(task(i + 1, 'Boat', 'in-progress', i + 1 < count ? [task(1, 'Sail', 'pending')] : []));
    write(dir, { master: { tasks } });
  },
  broken: dir => fs.writeFileSync(file(dir), '{"master":{"tasks":['),
});

function read(dir, data) {
  write(dir, data);
  return board.read({ path: dir });
}

test('bare and tagged tasks keep the same ids across number and string changes', t => {
  const dir = room(t);
  const bare = read(dir, { tasks: [task(2, 'Sail', 'pending', [task(1, 'Cut')])], metadata: {} });
  const master = { tasks: [task('2', 'Sail', 'pending', [task('1', 'Cut')])] };
  assert.deepEqual(bare.cards.map(c => c.id), ['2', '2.1']);
  assert.deepEqual(read(dir, { master }), bare);
  const zero = read(dir, { tasks: [task(0, 'Lamp', 'pending', [task(0, 'Shade')])] });
  assert.deepEqual(zero.cards.map(c => c.id), ['0', '0.0']);
  assert.deepEqual(read(dir, { master, tasks: [task(3, 'Old copy')] }), bare);
});

test('a new tag keeps the original ids and gives its own tasks and parts distinct ids', t => {
  const dir = room(t), master = { tasks: [task(1, 'Hull')] };
  const race = { tasks: [task(1, 'Sail', 'pending', [task(1, 'Cut')])] };
  assert.equal(read(dir, { master }).cards[0].id, '1');
  assert.deepEqual(read(dir, { master, race }).cards.map(c => c.id), ['1', 'race:1', 'race:1.1']);
  const repeated = read(dir, { tasks: [task(1, 'Hull'), task('1', '')] }).cards[1];
  assert.equal(repeated.id, '1 (2)');
  assert.equal(repeated.title, repeated.id);
});

test('groups name the parent and include tags only when two have tasks', t => {
  const dir = room(t), race = { tasks: [task(1, 'Sail', 'pending', [task(1, 'Cut')]), task(2, 'Hull')] };
  const groups = data => read(dir, data).cards.map(c => c.group);
  assert.deepEqual(groups({ race }), ['Sail', 'Sail', '']);
  assert.deepEqual(groups({ race, master: { tasks: [] } }), ['Sail', 'Sail', '']);
  assert.deepEqual(groups({ race, master: { tasks: [task(1, 'Rain')] } }), ['race · Sail', 'race · Sail', 'race', 'master']);
});

test('parents with the same title keep separate groups within a tag', t => {
  const parent = id => task(id, 'Tests', 'pending', [task(1, 'Float')]);
  const { cards } = read(room(t), {
    master: { tasks: [parent(1), parent(2)] }, race: { tasks: [parent(1)] },
  });
  assert.deepEqual(cards.map(c => c.group), [
    'master · Tests (1)', 'master · Tests (1)', 'master · Tests (2)', 'master · Tests (2)',
    'race · Tests', 'race · Tests',
  ]);
});

test('statuses keep unknown steps, omit cancellations and never claim an agent is working', t => {
  const statuses = ['pending', 'deferred', undefined, 'in-progress', 'done', 'completed', 'cancelled', 'Testing', 'constructor'];
  const { cards, steps } = read(room(t), { tasks: statuses.map((s, i) => task(i + 1, 'Boat', s)) });
  assert.deepEqual(cards.map(c => [c.state, c.step]), [
    ['todo', ''], ['todo', ''], ['todo', ''], ['doing', 'In progress'], ['done', ''], ['done', ''],
    ['doing', 'Testing'], ['doing', 'constructor'],
  ]);
  assert.deepEqual(steps, ['In progress', 'Review', 'Testing', 'constructor']);
  assert.ok(cards.every(c => c.working === false));
});

test('blocked gives directions in Task Master and review needs no answer', t => {
  const { cards: [blocked, review] } = read(room(t), { tasks: [
    { ...task(1, 'Sail', 'blocked'), description: 'Pick a colour', details: 'Agent instructions' },
    task(2, 'Hull', 'review'),
  ] });
  assert.equal(blocked.step, 'Blocked');
  assert.equal(blocked.summary, 'Pick a colour');
  assert.match(blocked.waiting.act, /status in Task Master/);
  assert.equal(blocked.waiting.choices, undefined);
  assert.deepEqual([review.state, review.step, review.waiting], ['doing', 'Review', null]);
  for (const key of ['answer', 'arrived', 'canAnswer', 'goes']) assert.ok(!(key in board));
});

test('only finished parts survive a done or cancelled parent', t => {
  const parts = [task(1, 'Cut', 'done'), task(2, 'Hoist', 'pending'), task(3, 'Paint', 'blocked')];
  const { cards } = read(room(t), { tasks: [task(1, 'Sail', 'done', parts), task(2, 'Flag', 'cancelled', parts)] });
  assert.deepEqual(cards.map(c => [c.id, c.group]), [['1', 'Sail'], ['1.1', 'Sail'], ['2.1', 'Flag']]);
});

test('updatedAt dates only finished work and missing dates stay unknown', t => {
  const updatedAt = '2026-05-01T10:00:00.000Z';
  const { cards } = read(room(t), { tasks: [
    { ...task(1, 'Sail', 'done'), updatedAt }, task(2, 'Flag', 'done'),
    { ...task(3, 'Hull', 'blocked'), updatedAt }, { ...task(4, 'Lamp', 'done'), updatedAt: 'bad' },
  ] });
  assert.deepEqual(cards.map(c => c.finishedAt), [updatedAt, undefined, undefined, undefined]);
  assert.equal(cards[2].waiting.since, undefined);
  assert.equal(cards[2].startedAt, undefined);
});

test('Task Master can save null for a task with no subtasks', t => {
  const dir = room(t), sail = task(2, 'Sail', 'pending', [task(1, 'Cut')]);
  const project = subtasks => read(dir, { master: { tasks: [task(1, 'Hull', 'done', subtasks), sail] } });
  const expected = project();
  assert.deepEqual(project(null), expected);
  assert.deepEqual(project([]), expected);
});

test('a fresh project is empty but damaged files explain what to check', t => {
  const dir = room(t), project = { path: dir };
  empty(dir);
  assert.deepEqual(board.read(project).cards, []);
  for (const [text, message] of [
    ['{"tasks":[', /JSON in tasks.json/], ['null', /tasks.json/], ['[]', /tasks.json/],
    ['{"race":{"tasks":{}}}', /tag “race”/], ['{"tasks":[null]}', /task 1 under “master”/],
    ['{"tasks":[{"subtasks":{}}]}', /subtasks.*list/],
    ['{"tasks":[{"subtasks":false}]}', /subtasks.*list/],
    ['{"tasks":[{"subtasks":[null]}]}', /subtask 1/], ['{"other":[]}', /no list of tasks/],
    ['{\n<<<<<<< HEAD\n}', /line 2/],
  ]) {
    fs.writeFileSync(file(dir), text);
    assert.throws(() => board.read(project), message);
  }
});

test('the project stays discoverable under the folder name if config is damaged or uses the default name', t => {
  const dir = room(t), find = () => board.find({ folders: [dir] })[0];
  empty(dir);
  assert.equal(find().name, path.basename(dir));
  fs.writeFileSync(config(dir), '{"global":{"projectName":"Lamp Shop"}}');
  assert.equal(find().name, 'Lamp Shop');
  fs.writeFileSync(config(dir), '{');
  assert.equal(find().name, path.basename(dir));
  assert.throws(() => board.read(find()), /config.json/);
});

test('switching to online storage changes the stamp and rejects a stale local copy', t => {
  const dir = room(t), project = { path: dir };
  usual(dir);
  const before = board.stamp(project);
  fs.writeFileSync(config(dir), '{"storage":{"type":"api"}}');
  assert.notEqual(board.stamp(project), before);
  assert.throws(() => board.read(project), /online/);
});

test('automatic storage uses the API only with both settings and explicit file storage wins', t => {
  const dir = room(t), api = { apiEndpoint: 'https://example.test', apiAccessToken: 'made-up' };
  usual(dir);
  function withStorage(storage) {
    fs.writeFileSync(config(dir), JSON.stringify({ storage }));
    return board.read({ path: dir });
  }
  for (const type of ['auto', undefined]) {
    assert.throws(() => withStorage({ type, ...api }), /online/);
    assert.ok(withStorage({ type, apiEndpoint: api.apiEndpoint }).cards.length);
    assert.ok(withStorage({ type, apiAccessToken: api.apiAccessToken }).cards.length);
  }
  assert.ok(withStorage({ type: 'file', ...api }).cards.length);
});

test('an atomic status change is visible even at the same size and time', t => {
  const dir = room(t), project = { path: dir };
  usual(dir);
  fs.utimesSync(file(dir), 1000, 1000);
  const before = board.stamp(project), size = fs.statSync(file(dir)).size;
  usual(dir, 'blocked');
  fs.utimesSync(file(dir), 1000, 1000);
  assert.equal(fs.statSync(file(dir)).size, size);
  assert.notEqual(board.stamp(project), before);
});

// Point AGENTTALES_TRY_TASKMASTER at an offline installation's dist/task-master.js.
// Outside macOS, run this trial with external networking disabled even during init.
const real = process.env.AGENTTALES_TRY_TASKMASTER;
test('a real Task Master project updates on the live server without a key', { skip: !real }, async t => {
  const home = room(t), dir = path.join(home, 'boats');
  fs.mkdirSync(dir);
  const env = { PATH: process.env.PATH, HOME: home, NO_COLOR: '1', TASKMASTER_SKIP_AUTO_UPDATE: '1' };
  const command = process.platform === 'darwin'
    ? ['/usr/bin/sandbox-exec', '-p', '(version 1)(allow default)(deny network*)', process.execPath]
    : [process.execPath];
  const run = (...args) => promisify(execFile)(command[0], [...command.slice(1), path.resolve(real), ...args],
    { cwd: dir, env, timeout: 60000 });
  await run('init', '-y', '--no-git', '--no-aliases', '--skip-install');
  const settings = JSON.parse(fs.readFileSync(config(dir), 'utf8'));
  settings.global.anonymousTelemetry = false;
  fs.writeFileSync(config(dir), JSON.stringify(settings));
  const [project] = board.find({ folders: [dir] });
  assert.deepEqual(board.read(project).cards, []);
  // init leaves no tasks.json and add-task needs one. Seed only the empty list to avoid starting a model.
  write(dir, { master: { tasks: [] } });
  await run('add-task', '--title=Sail', '--description=Cut a sail');
  await run('add-subtask', '--parent=1', '--title=Colour', '--description=Choose a colour');
  await run('set-status', '--id=1.1', '--status=in-progress');
  await run('tags', 'add', 'race');
  await run('tags', 'use', 'race');
  await run('add-task', '--title=Buoys', '--description=Mark the course');
  await run('set-status', '--id=1', '--status=blocked');
  const { cards } = board.read(project);
  assert.deepEqual(cards.map(c => [c.id, c.title, c.group, c.step]), [
    ['1', 'Sail', 'master · Sail', 'In progress'],
    ['1.1', 'Colour', 'master · Sail', 'In progress'],
    ['race:1', 'Buoys', 'race', 'Blocked'],
  ]);

  saveConfig({ folders: [dir] });
  const watch = new Watch();
  await watch.start();
  t.after(() => watch.stop());
  const server = await serve(watch, { port: 0, readOnly: true });
  t.after(() => server.close());
  async function counts() {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/projects');
    const { projects: [p] } = await response.json();
    assert.equal(p.problem, null);
    return [p.total, p.done, p.waiting];
  }
  assert.deepEqual(await counts(), [3, 0, 1]);
  await run('set-status', '--id=1', '--status=done');
  const start = Date.now();
  while ((await counts())[1] === 0 && Date.now() - start < 4500) await wait(50);
  assert.deepEqual(await counts(), [3, 1, 0]);
  t.diagnostic(`Task Master status visible after ${Date.now() - start} ms`);
});

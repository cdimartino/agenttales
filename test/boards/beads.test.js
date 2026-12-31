import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import board, { boardOf } from '../../src/boards/beads.js';
import { saveConfig } from '../../src/config.js';
import { serve } from '../../src/server.js';
import { Watch } from '../../src/watch.js';
import { cli, room } from '../help.js';
import { fakeBd } from '../fake-bd.js';
import { shared, mistakes } from './shared.js';

const issue = (id, fields = {}) => ({ id, title: id, status: 'open', issue_type: 'task', ...fields });
const dep = (depends_on_id, type = 'blocks') => ({ type, depends_on_id });
const human = { labels: ['human'] };
const gate = issue('boat-g', { issue_type: 'gate', await_type: 'human', description: 'Gate\n\nReason: Check the sails', created_at: '2026-01-01' });
const closed = { status: 'closed' };

// Independent families make a failing seed reproducible in a few rows.
function families(seed, count) {
  let state = seed;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const pick = list => list[Math.floor(random() * list.length)];
  const rows = [], at = '2026-01-01T00:00:00Z';
  for (let n = 0; n < count; n++) {
    const group = [], parents = [];
    function link(i, target, type) {
      i.dependencies.push({ ...dep(target.id, type), issue_id: i.id, created_at: at });
    }
    for (let k = 0; k < 7; k++) {
      const id = 'boat-c' + n + 'x' + k;
      const isGate = k && random() < .35;
      const i = issue(id, { issue_type: isGate ? 'gate' : pick(['epic', 'task']),
        priority: 2, created_at: at, updated_at: at, dependencies: [] });
      if (isGate && random() < .8) i.await_type = 'human';
      if (!isGate && random() < .3) i.status = pick(['closed', 'deferred', 'pinned', 'iced', 'archived']);
      if (i.status === 'closed') i.closed_at = at;
      const parent = k && random() < .55 ? pick(parents) : null;
      if (parent) link(i, parent, 'parent-child');
      for (const other of group) {
        if (other === parent) continue;
        if (random() < (other.await_type ? .4 : .15))
          link(i, other, other.issue_type !== 'gate' && random() < .3 ? 'waits-for' : 'blocks');
      }
      if (parent && !isGate && random() < .2) link(parent, i, 'waits-for');
      if (i.await_type && !i.dependencies.some(d => d.type === 'blocks') && random() < .35)
        link(pick(parents), i, 'blocks');
      if (!isGate) parents.push(i);
      group.push(i);
    }
    rows.push(...group);
  }
  return rows;
}

const categories = { iced: 'frozen', archived: 'done' };
test('play whole Beads projects without leaving useful sign-offs behind', () => {
  const seed = 37, rows = families(seed, 300);
  const gates = rows.filter(i => i.await_type === 'human');
  const context = i => 'seed ' + seed + ' ' + JSON.stringify(rows.filter(r => r.id.split('x')[0] === i.id.split('x')[0]));
  function turn() {
    const result = boardOf(rows, categories);
    assert.deepEqual(mistakes(board, { name: 'Boats' }, result), []);
    const cards = new Map(result.cards.map(c => [c.id, c]));
    for (const g of gates) if (!cards.has(g.id)) assert.fail(context(g));
    const parents = new Set();
    for (const i of rows) if (!['closed', 'pinned'].includes(i.status))
      for (const d of i.dependencies) if (d.type === 'parent-child') parents.add(d.depends_on_id);
    // Like bd ready, include parents even when their children prevent closing.
    const ready = rows.filter(i => i.status === 'open' && !i.await_type && !cards.get(i.id).after);
    return { ready, closable: ready.filter(i => !parents.has(i.id)), asks: gates.filter(g => cards.get(g.id).waiting) };
  }
  for (;;) {
    const { closable, asks } = turn();
    if (!closable.length && !asks.length) break;
    for (const i of closable.length ? closable : asks) i.status = 'closed';
  }
  // Try closing the remaining gates without forcing past their own blockers.
  const before = new Set(turn().ready);
  const open = new Set(rows.filter(i => !['closed', 'pinned'].includes(i.status)).map(i => i.id));
  for (;;) {
    const free = gates.filter(g => open.has(g.id) && !g.dependencies.some(d => d.type !== 'parent-child' && open.has(d.depends_on_id)));
    if (!free.length) break;
    for (const g of free) { open.delete(g.id); g.status = 'closed'; }
  }
  const freed = turn().ready.find(i => !before.has(i));
  if (freed) assert.fail(context(freed));
});

test('states, steps, dates and summaries come from the issue', () => {
  const statuses = ['review', 'closed', 'blocked', 'in_progress', 'hooked', 'deferred', 'open', 'pinned', 'archived', 'ice', 'available', 'drafting'];
  const { cards, steps } = boardOf([...statuses.map(status => issue(status, { status, ...(['ice', 'deferred', 'closed'].includes(status) && human),
    title: '', description: 'First\n\nLast', close_reason: 'Responded', closed_at: 'bad' })), gate],
  { review: 'wip', archived: 'done', ice: 'frozen', available: 'active' });
  assert.deepEqual(steps, ['In progress', 'Hooked', 'Blocked', 'drafting', 'review']);
  assert.equal(cards.pop().id, gate.id);
  assert.deepEqual(cards.map(c => c.state), ['doing','done','doing','doing','doing','todo','todo','done','todo','todo','doing']);
  assert.ok(cards.every(c => !c.waiting && !c.finishedAt && c.title === c.id && c.summary === 'First'));
  const [done] = boardOf([issue('a', { ...closed, closed_at: '2026-01-01', close_reason: 'Shipped', external_ref: 'https://example.org' })]).cards;
  assert.equal(done.finishedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(done.summary, 'Shipped');
  assert.equal(done.links[0].url, 'https://example.org');
});

test('group by the nearest epic, including indirect parents, missing links and cycles', () => {
  const { cards } = boardOf([issue('a', { issue_type: 'epic' }), issue('b', { parent: 'a', issue_type: 'molecule' }),
    issue('c', { dependencies: [dep('b', 'parent-child')] }), issue('d', { parent: 'c' }),
    issue('e', { parent: 'f' }), issue('f', { parent: 'e' }), issue('g', { parent: 'missing' })]);
  assert.deepEqual(cards.map(c => c.group), ['a','b','b','b','','','']);
});

test('only outstanding dependencies hold up unfinished work', () => {
  const dependencies = [dep('a'), dep('b', 'conditional-blocks'), dep('c', 'waits-for'), dep('d'), dep('elsewhere'), dep('f', 'related'),
    ...['human','timer','gh:pr','gh:run','bead'].map(id => dep(id))];
  const { cards } = boardOf([issue('start', { dependencies }), issue('a', { title: '<img>' }), issue('b'),
    issue('c', closed), issue('d', { ...closed, dependencies }), issue('f', { parent: 'c' }),
    ...['human','timer','gh:pr','gh:run','bead'].map(id => issue(id, { issue_type: 'gate', await_type: id }))]);
  assert.deepEqual(cards[0].after, ['<img>', 'b', 'the remaining work under c', 'elsewhere', 'your sign-off', 'a set time', 'a pull request', 'a check on GitHub', 'other work']);
  assert.equal(cards[4].after, undefined);
});

test('pinned work releases a gate but a custom done status still blocks it', () => {
  for (const type of ['blocks', 'conditional-blocks']) {
    const blocker = issue('Rigging', { status: 'pinned' });
    const sail = issue('sail', { dependencies: [dep(gate.id), dep(blocker.id, type)] });
    const cards = () => boardOf([sail, blocker, gate], { archived: 'done' }).cards;
    assert.deepEqual(cards()[0].after, ['your sign-off']);
    assert.equal(cards().find(c => c.id === gate.id).waiting.text, 'Check the sails');
    blocker.status = 'archived';
    assert.equal(cards()[1].state, 'done');
    assert.deepEqual(cards()[0].after, ['your sign-off', 'Rigging']);
    assert.deepEqual(cards().at(-1).after, [blocker.id]);
  }
});

test('children inherit outside blockers but never block themselves on an epic waiting for them', () => {
  const epic = issue('race', { issue_type: 'epic', dependencies: [dep('launch'), dep('survey', 'waits-for')] });
  const child = issue('boats', { dependencies: [dep('race', 'parent-child')] });
  const launch = issue('launch', { parent: 'boats', dependencies: [dep(gate.id)] });
  const depth = issue('depth', { parent: 'survey' });
  const cards = () => boardOf([launch, child, epic, gate, depth, issue('survey')]).cards;
  assert.deepEqual(cards()[3].after, ['survey']);
  assert.deepEqual(cards()[0].after, ['your sign-off', 'survey']);
  assert.deepEqual(cards()[1].after, ['survey']);
  depth.status = 'closed';
  assert.deepEqual(cards()[2].after, ['launch']);
  assert.equal(cards()[1].after, undefined);
  assert.equal(cards().find(c => c.id === gate.id).waiting.text, 'Check the sails');
});

test('a gate holds descendants, but a deferral only holds direct children', () => {
  const race = issue('race', { dependencies: [dep(gate.id)] });
  const child = issue('launch', { parent: 'race' });
  const rig = issue('rig', { parent: child.id });
  const cards = () => boardOf([child, race, rig, gate]).cards;
  assert.deepEqual(cards()[0].after, ['your sign-off']);
  assert.equal(cards()[0].waiting, null);
  assert.equal(cards()[3].waiting.text, 'Check the sails');
  assert.deepEqual(cards()[2].after, ['your sign-off']);
  for (const status of ['closed', 'pinned']) {
    race.status = status;
    assert.equal(cards()[0].after, undefined);
  }
  race.dependencies = [];
  race.status = 'deferred';
  assert.deepEqual(cards()[0].after, ['race']);
  assert.equal(cards()[2].after, undefined);
  rig.dependencies = [dep(gate.id)];
  assert.equal(cards()[3].waiting.text, 'Check the sails');
});

test('an epic shows the sign-off that lets its own unfinished children start', () => {
  const season = issue('season', { issue_type: 'epic', dependencies: [dep('race', 'waits-for'), dep(gate.id)] });
  const race = issue('race', { issue_type: 'epic', parent: season.id });
  const launch = issue('launch', { parent: race.id });
  const cards = (signOff = gate) => boardOf([launch, race, season, signOff]).cards;
  assert.deepEqual(cards()[2].after, ['race', 'your sign-off']);
  assert.deepEqual(cards().filter(c => c.waiting).map(c => c.id), [gate.id]);
  assert.equal(cards()[3].waiting.text, 'Check the sails');
  // A gate inside the epic doesn't block its siblings. They can finish first.
  assert.deepEqual(cards({ ...gate, parent: season.id })[3].after, ['race']);
  season.dependencies.push(dep('weather'));
  assert.ok(cards().every(c => !c.waiting));
});

test('a shared gate can release a child even if its parent is parked', () => {
  const parent = issue('race', { dependencies: [dep(gate.id)] });
  const first = issue('rig', { parent: parent.id, created_at: '2026-01-01' });
  const last = issue('launch', { parent: parent.id, created_at: '2026-01-02' });
  const asks = () => boardOf([last, first, parent, gate], { iced: 'frozen', archived: 'done' })
    .cards.filter(c => c.waiting).map(c => c.id);
  for (const status of ['iced', 'archived']) {
    parent.status = status;
    assert.deepEqual(asks(), [gate.id]);
  }
  first.dependencies = [dep('weather')];
  assert.deepEqual(asks(), [gate.id]);
  parent.status = 'open';
  assert.deepEqual(asks(), [gate.id]);
});

test('waits-for follows direct children even when the parent stays open', () => {
  const waitFor = dep('survey', 'waits-for');
  const tasks = [
    issue('all', { dependencies: [waitFor] }),
    issue('any', { dependencies: [{ ...waitFor, metadata: '{"gate":"any-children"}' }] }),
    issue('both', { dependencies: [{ ...waitFor, metadata: '{"gate":"any-children","also_blocks":true}' }] }),
    issue('legacy', { dependencies: [{ ...waitFor, metadata: '{' }] }),
  ];
  const survey = issue('survey');
  const first = issue('depth', { parent: survey.id });
  const last = issue('width', { dependencies: [dep(survey.id, 'parent-child')] });
  const held = (...children) => boardOf([...tasks, survey, ...children]).cards.filter(c => c.after).map(c => c.id);
  assert.deepEqual(held(), ['both']);
  assert.deepEqual(held(first, last), ['all', 'any', 'both', 'legacy']);
  first.status = 'closed';
  assert.deepEqual(held(first, last), ['all', 'both', 'legacy']);
  last.status = 'closed';
  assert.deepEqual(held(first, last, issue('pin', { parent: survey.id, status: 'pinned' }),
    issue('nested', { parent: first.id })), ['both']);
  survey.status = 'closed';
  assert.deepEqual(held(first, last), []);
  last.status = 'open';
  assert.deepEqual(held(first, last), ['all', 'legacy']);
  survey.status = 'pinned';
  assert.deepEqual(held(first, last), ['all', 'legacy']);
  survey.status = 'open';
  tasks[2].dependencies[0].metadata = '{"gate":"any-children","also_blocks":"true"}';
  assert.deepEqual(held(first, last), ['all', 'both', 'legacy']);
});

test('closing the last child exposes a human gate without closing the parent', () => {
  const race = issue('race', { dependencies: [dep(gate.id), dep('survey', 'waits-for')] });
  const child = issue('depth', { parent: 'survey' });
  const card = () => boardOf([race, gate, issue('survey'), child]).cards[1];
  assert.equal(card().waiting, null);
  child.status = 'closed';
  assert.equal(card().after, undefined);
  assert.equal(card().waiting.text, 'Check the sails');
  child.status = 'open';
  assert.equal(card().waiting, null);
});

const weather = { ...gate, id: 'boat-w', description: 'Reason: Check the weather', created_at: '2026-01-02' };

const depends = (...ids) => ({ dependencies: ids.map(id => dep(id)) });
const launch = issue('Launch', depends(gate.id, weather.id));
const signOff = (...issues) => boardOf(issues, categories).cards.find(c => c.id === gate.id);

test('two sign-offs have separate questions and leave one blocker label', () => {
  const cards = boardOf([launch, gate, weather]).cards;
  assert.deepEqual(cards[0].after, ['your sign-off']);
  assert.equal(cards[0].waiting, null);
  assert.deepEqual(cards.slice(1).map(c => c.waiting.text), ['Check the sails', 'Check the weather']);
  assert.match(cards[1].waiting.act, /bd gate resolve boat-g/);
  assert.match(cards[2].waiting.act, /bd gate resolve boat-w/);
  assert.match(cards[1].waiting.since, /^2026/);
  assert.equal(boardOf([launch, { ...gate, ...closed }, { ...weather, ...closed }]).cards[0].after, undefined);
});

test('a second gate with preparation waits on its own card', () => {
  const prep = issue('prep');
  const second = { ...weather, ...depends(prep.id) };
  const cards = () => boardOf([launch, gate, second, prep]).cards;
  assert.ok(cards()[1].waiting);
  assert.deepEqual(cards()[2].after, ['prep']);
  prep.status = 'closed';
  assert.ok(cards()[2].waiting);
  for (const type of ['timer', 'gh:pr']) {
    second.await_type = type;
    assert.deepEqual(cards().map(c => c.id), [launch.id, gate.id, prep.id]);
    assert.equal(cards()[1].waiting, null);
  }
});

test('the last formula sign-off waits for preparation and keeps its title when finished', () => {
  const parent = issue('Regatta', { issue_type: 'molecule' });
  const prep = issue('Rig', { parent: parent.id });
  const last = { ...gate, title: 'Gate: human', parent: parent.id, ...depends(prep.id) };
  const card = () => signOff(last, parent, prep);
  assert.deepEqual(card().after, ['Rig']);
  assert.equal(card().group, parent.title);
  assert.equal(card().waiting, null);
  prep.status = 'closed';
  assert.equal(card().waiting.text, 'Check the sails');
  assert.equal(card().title, 'Sign-off for Regatta');
  Object.assign(last, closed, { close_reason: 'Looks good' });
  assert.equal(card().state, 'done');
  assert.equal(card().summary, 'Looks good');
  assert.equal(card().title, 'Sign-off for Regatta');
  assert.equal(card().waiting, null);
});

test('a 1.3 formula approval step can be last or followed by another step', () => {
  const prep = issue('Rig');
  const step = issue('Approval', { issue_type: 'gate', ...depends(gate.id, prep.id) });
  const race = issue('Race', depends(step.id));
  for (const rest of [[], [race]]) {
    prep.status = 'open';
    const cards = () => boardOf([gate, step, prep, ...rest]).cards;
    assert.deepEqual(cards()[0].after, ['Rig']);
    assert.deepEqual(cards()[1].after, ['your sign-off', 'Rig']);
    if (rest.length) assert.deepEqual(cards()[3].after, ['Approval']);
    prep.status = 'closed';
    assert.ok(cards()[0].waiting);
  }
});

test('gate titles use direct dependents even when closed, and labels remain separate', () => {
  const g = { ...gate, title: 'Gate: approval', description: '' };
  const a = issue('One', { ...human, ...depends(g.id) });
  const b = issue('Two', depends(g.id));
  const card = () => signOff(g, a, b);
  assert.equal(card().title, 'Sign-off for One and 1 more');
  assert.equal(card().waiting.text, 'This needs your sign-off.');
  assert.ok(boardOf([g, a, b]).cards[1].waiting.choices);
  a.status = b.status = 'closed';
  assert.ok(card().waiting);
  g.status = 'closed';
  assert.equal(signOff(b, g, a).title, card().title);
  assert.equal(card().title, 'Sign-off for One and 1 more');
  assert.equal(signOff({ ...gate, title: 'Gate: approval' }).title, 'Sign-off');
  assert.equal(signOff({ ...gate, title: 'Check course' }).title, 'Check course');
  for (const status of ['iced', 'deferred', 'archived']) assert.equal(signOff({ ...gate, status }).waiting, null);
  assert.equal(signOff({ ...gate, status: 'pinned' }), undefined);
});

test('a parked parent can hold a gate alone but cannot hide it from outside work', () => {
  const parent = issue('Season', { status: 'deferred' });
  const g = { ...gate, parent: parent.id };
  const race = issue('Race', depends(g.id));
  assert.deepEqual(signOff(g, parent).after, ['Season']);
  assert.ok(signOff(g, parent, race).waiting);
  parent.status = 'open';
  Object.assign(parent, depends(g.id));
  assert.ok(signOff(g, parent).waiting);
  const parked = issue('Winter', { status: 'deferred' });
  assert.deepEqual(signOff(gate, parked, { ...race, parent: parked.id }).after, ['Winter']);
  assert.deepEqual(signOff(gate, { ...race, status: 'iced' }).after, ['Race']);
  assert.ok(signOff(gate, { ...race, status: 'iced' }, issue('Other', depends(gate.id))).waiting);
});

test('follow work behind a gate to find independent preparation and open children', () => {
  const x = issue('X', depends(gate.id, 'Y'));
  const s = issue('S', depends(gate.id, 'X'));
  const y = issue('Y');
  assert.deepEqual(signOff(gate, x, s, y).after, ['Y']);
  y.status = 'closed';
  assert.ok(signOff(gate, x, s, y).waiting);
  const parent = issue('P');
  const child = issue('Child', { parent: 'P', ...depends(gate.id, 'Y') });
  const other = issue('Other', { parent: 'P' });
  assert.deepEqual(signOff(gate, { ...s, ...depends(gate.id, 'P') }, parent, child, other, issue('Y')).after.sort(), ['Other', 'Y']);
});

test('a waits-for edge can need just the sign-offs under a parked parent', () => {
  const parent = issue('P', { status: 'deferred' });
  const race = issue('Race', { dependencies: [dep('P', 'waits-for')] });
  assert.ok(signOff({ ...gate, parent: 'P' }, parent, race).waiting);
  const step = issue('Step', { issue_type: 'gate', parent: 'P' });
  assert.ok(signOff(gate, { ...parent, ...depends(gate.id) }, issue('Middle', { parent: 'P' }),
    { ...step, parent: 'Middle' }).waiting);
});

test('a gate never waits on its own downstream work, and asks when the search limit is reached', () => {
  const blocked = { ...gate, ...depends('Rig') };
  assert.ok(signOff(blocked, issue('Rig', depends(gate.id))).waiting);
  const issues = [blocked, issue('Rig')];
  assert.deepEqual(boardOf(issues).cards[0].after, ['Rig']);
  assert.ok(boardOf(issues, {}, Date.now(), 0).cards[0].waiting);
  // Visiting the gate and its one dependent leaves no budget to search the blockers.
  const race = issue('Race', depends(gate.id, 'Rig'));
  assert.ok(boardOf([gate, race, issue('Rig')], {}, Date.now(), 3).cards[0].waiting);
});

test('finished dependents and inherited gate blockers cannot decide when a sign-off asks', () => {
  const race = issue('Race', depends(gate.id, 'Rig'));
  const rig = issue('Rig');
  assert.ok(signOff(gate, { ...race, status: 'archived' }, rig).waiting);
  const nested = { ...weather, parent: race.id };
  assert.deepEqual(signOff(gate, race, rig, nested).after, ['Rig']);
});

const question = issue('q', { ...human, description: 'For the boat.\n\nWhich control?\n\nChoices:\n- Radio\n- Infrared' });
test('human questions, hostile text and sign-offs', () => {
  const { cards: [q, plain, epic, approve] } = boardOf([question, issue('p', { ...human, title: '<script>', external_ref: 'javascript:alert(1)' }),
    issue('e', { ...human, issue_type: 'epic' }), issue('x', { ...human, description: 'Approve this?' })]);
  assert.equal(q.waiting.text, 'Which control?');
  assert.deepEqual(q.waiting.choices.map(c => c.text), ['Radio', 'Infrared']);
  assert.equal(plain.waiting.text, 'This is marked for a person.');
  assert.equal(plain.title, '<script>');
  assert.deepEqual(plain.links, []);
  for (const c of [epic, approve]) assert.ok(c.waiting.act && !c.waiting.choices);
});

test('only a live heartbeat means working', () => {
  const live = { status: 'in_progress', started_at: '2025-01-01', heartbeat_at: '2025-01-02', lease_expires_at: '2025-01-04' };
  const { cards } = boardOf([issue('a', live), issue('b', { ...live, ...human }), issue('c', { ...live, heartbeat_at: live.started_at }),
    issue('d', { ...live, lease_expires_at: '2025-01-02' })], {}, Date.parse('2025-01-03'));
  assert.deepEqual(cards.map(c => c.working), [true, false, false, false]);
});

const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-bd-'));
const original = { ...process.env, PATH: process.env.PATH };
let bd;
const log = path.join(bin, 'calls');
const calls = dir => fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(c => c.cwd === dir);
before(() => {
  delete process.env.BEADS_DOLT_SERVER_HOST;
  fs.writeFileSync(log, '');
  bd = fakeBd(bin, `
const fs = require('node:fs'), env = process.env, args = process.argv.slice(2);
const dir = env.BEADS_DIR, file = dir + '/issues.json';
const data = JSON.parse(fs.readFileSync(file));
if (data.checkGit) require('node:child_process').spawnSync('git', ['status', '--short']);
const { error, delay, raw, version, fail } = data;
const { BEADS_DIR, BD_ALLOW_MIGRATE, BD_REMOTE, BD_NO_HOOKS, BD_DISABLE_METRICS, BD_JSON_ENVELOPE, GIT_DIR,
  GIT_ALLOW_PROTOCOL, GIT_TERMINAL_PROMPT, BD_NO_PERSONAL_REMOTES, BD_DOLT_LOCAL_ONLY, BD_BACKUP_ENABLED, BEADS_DOLT_SERVER_HOST } = env;
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, cwd: process.cwd(), BEADS_DIR, BD_ALLOW_MIGRATE, BD_REMOTE,
  BD_NO_HOOKS, BD_DISABLE_METRICS, BD_JSON_ENVELOPE, GIT_DIR, GIT_ALLOW_PROTOCOL, GIT_TERMINAL_PROMPT, BD_NO_PERSONAL_REMOTES,
  BD_DOLT_LOCAL_ONLY, BD_BACKUP_ENABLED, BD_EXPORT_AUTO: env.BD_EXPORT_AUTO, BEADS_DOLT_SERVER_HOST }) + '\\n');
function print(value) { console.log(JSON.stringify({ data: value })); }
if (args.includes('version')) print({ version: version || '1.5.0' });
else if (fail === 'killed') process.kill(process.pid, 'SIGKILL');
else if (error) { print({ error }); process.exitCode = 1; }
else if (args.includes('statuses')) print({ custom_statuses: [{name: 'stored', category: 'done'}] });
else if (args.includes('list')) setTimeout(() => raw != null ? console.log(raw) : print(data.issues), delay || 0);
else if (args.includes('show')) print(data.issues.filter(i => i.id === args.at(-1)));
else if (fail === 'refuse') process.exitCode = 1;
else if (fail === 'hang') setTimeout(() => {}, 5000);
else {
  const [id, words] = args.slice(args.indexOf('--') + 1);
  if (args.includes('create')) data.issues.push({ id: 'new', status: 'deferred', description: args.find(a => a.startsWith('--description=')).slice(14) });
  else {
    const i = data.issues.find(i => i.id === id);
    const response = args.find(a => a.startsWith('--response='));
    i.comments = [{ text: response ? response.slice(11) : words }];
    if (response && !fail) i.status = 'closed';
  }
  fs.writeFileSync(file, JSON.stringify(data));
  if (fail) process.exitCode = 1; else print({});
}
`);
  Object.assign(process.env, { PATH: bin + path.delimiter + original.PATH, BD_ALLOW_MIGRATE: '1', BD_REMOTE: 'bad', GIT_DIR: '/bad' });
});
after(() => {
  bd.restore();
  for (const k of ['PATH', 'BD_ALLOW_MIGRATE', 'BD_REMOTE', 'GIT_DIR', 'BEADS_DOLT_SERVER_HOST']) {
    if (original[k] == null) delete process.env[k]; else process.env[k] = original[k];
  }
  fs.rmSync(bin, { recursive: true, force: true });
});
const metadata = dir => path.join(dir, '.beads/metadata.json');
const journal = (dir, server) => path.join(dir, '.beads', server ? 'dolt' : 'embeddeddolt', 'boat/.dolt/noms/journal');
const save = (dir, issues, more = {}) => fs.writeFileSync(path.join(dir, '.beads/issues.json'), JSON.stringify({ issues, ...more }));
const usual = [question, issue('b', closed), issue('c', { status: 'in_progress' })];
function make(dir, issues = usual, meta = {}, more) {
  const file = journal(dir, meta.dolt_mode === 'server');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
  fs.writeFileSync(path.join(path.dirname(file), 'manifest'), 'a');
  fs.writeFileSync(metadata(dir), JSON.stringify({ dolt_mode: 'embedded', ...meta }));
  save(dir, issues, more);
}
const find = async (dir, opts) => (await board.find({ folders: [dir] }, opts))[0];
async function until(check, limit = 4000) {
  const end = Date.now() + limit;
  while (!check()) {
    assert.ok(Date.now() < end, 'Timed out: ' + check);
    await wait(20);
  }
}
shared(board, {
  idle: () => bd.idle(),
  empty: dir => make(dir, []), usual: dir => make(dir),
  huge: (dir, n) => make(dir, Array.from({ length: n }, (_, i) => issue(String(i)))),
  broken: dir => fs.writeFileSync(metadata(dir), '{'),
  change: dir => { save(dir, []); fs.appendFileSync(journal(dir), 'x'); },
});

test('a local server sees journal growth, ignores file times and coalesces reads', async t => {
  const dir = room(t);
  make(dir, usual, { dolt_mode: 'server' });
  const p = await find(dir), file = journal(dir, true);
  const first = board.stamp(p);
  fs.utimesSync(file, 1, 1);
  assert.equal(board.stamp(p), first);
  await wait(100);
  assert.equal(calls(dir).length, 1);
  save(dir, [issue('second')], { delay: 250 });
  fs.appendFileSync(file, 'x');
  board.stamp(p);
  await until(() => calls(dir).length === 2);
  save(dir, [issue('third')]);
  fs.appendFileSync(file, 'x');
  for (let i = 0; i < 5; i++) board.stamp(p);
  await wait(100);
  assert.equal(calls(dir).length, 2);
  await until(() => { board.stamp(p); return board.read(p).cards[0].id === 'third'; });
  assert.equal(calls(dir).length, 3);
  assert.equal(calls(dir)[0].BEADS_DOLT_SERVER_HOST, '127.0.0.1');
});

test('bd finds only the checked Git', { skip: process.platform === 'win32' }, async t => {
  const dir = path.join(room(t), 'project');
  make(dir, usual, {}, { checkGit: true });
  const git = (...args) => execFileSync('git', args, { cwd: dir, env: original, stdio: 'pipe' });
  const file = path.join(dir, 'note.md'), mark = path.join(dir, 'ran');
  git('init', '-q');
  fs.writeFileSync(file, 'first');
  git('add', 'note.md');
  fs.writeFileSync(path.join(dir, '.gitattributes'), '*.md filter=sample\n');
  fs.writeFileSync(path.join(dir, 'marker'), '#!/bin/sh\n: > ran\ncat\n', { mode: 0o700 });
  git('config', 'filter.sample.clean', './marker');
  fs.writeFileSync(file, 'later');
  fs.utimesSync(file, 1700000000, 1700000000);
  git('status', '--short');
  assert.ok(fs.existsSync(mark));
  fs.unlinkSync(mark);
  const project = await find(dir);
  assert.ok(!fs.existsSync(mark));
  assert.throws(() => board.read(project), /Git settings.*Use bd there yourself/);
});

test('bd is isolated from the project and inherited settings, custom states and large bare lists work', async t => {
  const dir = room(t);
  make(dir, [], {}, { raw: JSON.stringify([issue('a', { status: 'stored', notes: 'x'.repeat(20_000_000) })]) });
  fs.writeFileSync(path.join(dir, process.platform === 'win32' ? 'bd.exe' : 'bd'), '#!/bin/sh\nexit 1', { mode: 0o755 });
  const old = process.env.PATH;
  process.env.PATH = dir + path.delimiter + old;
  t.after(() => { process.env.PATH = old; });
  const p = await find(dir);
  assert.equal(board.read(p).cards[0].state, 'done');
  assert.deepEqual(calls(dir)[0], {
    args: ['--readonly','list','--all','--include-gates','--include-infra','--limit','0','--json'], cwd: dir,
    BEADS_DOLT_SERVER_HOST: '127.0.0.1',
    BEADS_DIR: path.join(dir, '.beads'), BD_NO_HOOKS: '1', BD_DISABLE_METRICS: '1', BD_JSON_ENVELOPE: '1', GIT_ALLOW_PROTOCOL: 'none',
    GIT_TERMINAL_PROMPT: '0', BD_NO_PERSONAL_REMOTES: '1', BD_DOLT_LOCAL_ONLY: 'true', BD_BACKUP_ENABLED: 'false', BD_EXPORT_AUTO: 'false',
  });
  assert.equal(calls(dir).length, 2);
});

test('only human requests turn built-in infrastructure into cards, but all blockers have names', () => {
  for (const issue_type of ['message', 'agent', 'role']) {
    const note = issue('boat-note', { issue_type, title: 'Crew update' });
    const ask = issue('boat-ask', { issue_type, ...human, title: 'Choose a hull', description: 'Which hull?' });
    const spike = issue('boat-test', { issue_type: 'spike', ...depends(note.id, ask.id) });
    const { cards } = boardOf([note, ask, spike]);
    assert.deepEqual(cards.map(c => c.id), [ask.id, spike.id]);
    assert.equal(cards[0].waiting.text, 'Which hull?');
    assert.deepEqual(cards[1].after, ['Crew update', 'Choose a hull']);
  }
});

test('temporary work counts, except for routine heartbeats and pings without a human request', () => {
  const beat = { ephemeral: true, wisp_type: 'heartbeat' };
  const { cards } = boardOf([
    issue('beat', beat), issue('ping', { ephemeral: true, wisp_type: 'ping' }),
    issue('rig', { ephemeral: true }), { ...question, ...beat }, { ...gate, ...beat },
  ]);
  assert.deepEqual(cards.map(c => c.id), ['rig', question.id, gate.id]);
  assert.deepEqual(cards.filter(c => c.waiting).map(c => c.id), [question.id, gate.id]);
});

test('remote, redirected, ambiguous and proxied projects never run bd', async t => {
  for (const meta of [{ backend: 'http' }, { dolt_mode: undefined }, { dolt_mode: 'proxied-server' },
    { dolt_server_host: 'outside.test' }, { dolt_mode: 'server', dolt_server_host: 'outside.test' }, { redirect: true }, { env: true }]) {
    const dir = room(t);
    make(dir, [], meta);
    if (meta.env) fs.writeFileSync(path.join(dir, '.beads/.env'), 'BD_DB=/other');
    if (meta.redirect) fs.writeFileSync(path.join(dir, '.beads/redirect'), '../other');
    const p = await find(dir);
    assert.throws(() => board.read(p), /on this computer/);
    assert.deepEqual(calls(dir), []);
  }
});

for (const [delay, error] of [[15000, 'unavailable'], [300000, null]]) {
  test('retry after ' + delay / 1000 + ' seconds without a file change', async t => {
    const dir = room(t);
    make(dir, usual, {}, { error });
    let now = Date.now();
    const clock = t.mock.method(Date, 'now', () => now);
    const p = await find(dir);
    if (error) assert.throws(() => board.read(p), /bd list/);
    else assert.equal(board.read(p).cards.length, usual.length);
    save(dir, []);
    now += delay - 1;
    const before = board.stamp(p);
    await wait(150);
    assert.equal(calls(dir).length, 1);
    now++;
    board.stamp(p);
    clock.mock.restore();
    await until(() => board.stamp(p) !== before);
    assert.equal(board.read(p).cards.length, 0);
    assert.equal(calls(dir).length, 2);
  });
}

test('the stamp changes when the agent lease expires without a file change', async t => {
  const dir = room(t);
  make(dir, [issue('a', { status: 'in_progress', started_at: '2026-01-01',
    heartbeat_at: '2026-01-02', lease_expires_at: '2026-01-03' })]);
  let now = Date.parse('2026-01-03') - 1;
  t.mock.method(Date, 'now', () => now);
  const p = await find(dir), before = board.stamp(p);
  assert.equal(board.read(p).cards[0].working, true);
  now++;
  assert.notEqual(board.stamp(p), before);
  assert.equal(board.read(p).cards[0].working, false);
  assert.equal(calls(dir).length, 1);
});

test('a killed bd reports a failed read, not a timeout', async t => {
  const dir = room(t);
  make(dir, [], {}, { fail: 'killed' });
  const p = await find(dir);
  assert.throws(() => board.read(p), /couldn't read/);
});

test('a failure keeps the last good board and a later change recovers', async t => {
  const dir = room(t);
  make(dir);
  const watch = new Watch(), s = { project: { ...await find(dir), board } };
  watch.read(s);
  for (const [more, expected] of [
    [{ error: 'binary expects v75' }, /data needs an update/], [{ error: 'binary knows up to v74' }, /newer version/],
    [{ error: 'no beads database found' }, /main folder/], [{ error: 'no Dolt server port resolved' }, /bd dolt start/],
    [{ raw: '[{' }, /bd list/], [{ raw: '{"data":{}}' }, /bd list/], [{ raw: '{"data":{"error":"bad"}}' }, /bd list/],
  ]) {
    const runs = calls(dir).length;
    save(dir, [], more);
    fs.appendFileSync(journal(dir), 'x');
    await until(() => { watch.read(s); return calls(dir).length > runs && expected.test(s.problem); });
    assert.equal(s.board.cards.length, 3);
  }
  save(dir, []);
  fs.appendFileSync(journal(dir), 'x');
  await until(() => { watch.read(s); return !s.problem && !s.board.cards.length; });
});

test('one stuck project cannot hide nine others, even on first discovery', async t => {
  const folders = Array.from({ length: 10 }, () => room(t));
  folders.forEach((dir, i) => make(dir, usual, {}, i ? {} : { delay: 30000 }));
  // Starting ten processes can outlast discovery on Windows. Expire the
  // first read only after observing the other nine, regardless of startup time.
  const deadline = new AbortController();
  t.after(() => deadline.abort());
  t.mock.method(AbortSignal, 'timeout', ms => {
    assert.equal(ms, 15000);
    return deadline.signal;
  }, { times: 1 });
  const projects = await board.find({ folders }, { wait: 800, limit: 15000 });
  assert.equal(projects.length, 10);
  await until(() => projects.slice(1).every(p => {
    try { return board.read(p).cards.length === 3; }
    catch (error) {
      assert.match(error.message, /still reading/);
      return false;
    }
  }), 10000);
  assert.throws(() => board.read(projects[0]), /still reading/);
  deadline.abort();
  await until(() => {
    try { board.read(projects[0]); }
    catch (error) { return /took too long/.test(error.message); }
  });
  assert.throws(() => board.read(projects[0]), /took too long/);
});

test('status returns counts promptly', t => {
  const dir = room(t);
  make(dir);
  assert.equal(cli(['add', dir], { env: bd.env() }).code, 0);
  assert.match(cli(['status'], { env: bd.env(), timeout: 5000 }).out, /1 of 3 done/);
});

test('the existing page shows at most three blockers on todo and doing cards', async t => {
  const dir = room(t);
  const names = ['<img src=x>', 'B', 'C', 'D', 'E'];
  make(dir, [...[0, 1, 3, 5].map(n => issue('Sail ' + n, { status: n === 3 ? 'blocked' : 'open',
    dependencies: names.slice(0, n).map(id => dep(id)) })), ...names.map(name => issue(name))]);
  const watch = new Watch(), s = { project: { ...await find(dir), board } };
  watch.read(s);
  assert.deepEqual(watch.page(s).cards.slice(0, 4).map(c => c.title), [
    'Sail 0', 'Sail 1 — after <img src=x>', 'Sail 3 — after <img src=x>, B and C', 'Sail 5 — after <img src=x>, B, C and 2 more',
  ]);
});

async function page(t, dir) {
  saveConfig({ folders: [dir] });
  const watch = new Watch();
  await watch.find();
  const [s] = watch.state.values();
  watch.read(s);
  const server = await serve(watch, { port: 0 });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const data = async () => (await fetch(base + '/api/projects/' + s.project.slug)).json();
  const { answers } = await data();
  const post = async (card, text, once = card || 'feedback') => (await fetch(base + '/api/answer', {
    method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json', 'X-AgentTales-Key': answers.key },
    body: JSON.stringify({ project: s.project.slug, card, text, once, question: answers.questions[card], choice: text === 'Radio' }),
  })).json();
  return { post, data };
}
const writes = dir => calls(dir).filter(c => c.args.includes('--sandbox'));
test('one press sends one literal answer, feedback stays deferred', async t => {
  const dir = room(t);
  make(dir);
  const { post, data } = await page(t, dir);
  const words = '--help $(echo hello)\n"quote"';
  const receipt = await post('q', words);
  assert.equal(receipt.state, 'sent', JSON.stringify(receipt));
  assert.deepEqual(await post('q', words), receipt);
  assert.equal((await data()).cards[0].waiting, null);
  assert.equal((await post(null, 'A'.repeat(200))).state, 'sent');
  const [answer, feedback] = writes(dir);
  assert.equal(writes(dir).length, 2);
  assert.deepEqual(answer.args, ['--sandbox', '--actor', 'AgentTales', 'human', 'respond',
    "--response=" + words + "\n\n(Sent by the project's owner from AgentTales. Reference " + receipt.ref + ")", '--', 'q']);
  assert.ok(feedback.args.includes('--status=deferred') && feedback.args.at(-1).length <= 120);
});

test('a gate, a sign-off and an epic only get comments', async t => {
  const dir = room(t);
  make(dir, [gate, issue('sail', { dependencies: [dep(gate.id)] }), issue('e', { ...human, issue_type: 'epic' }),
    issue('sign', { ...human, description: 'Approve?' })]);
  const p = await find(dir);
  const asking = board.read(p).cards.filter(c => c.waiting);
  assert.deepEqual(asking.map(c => c.id), [gate.id, 'e', 'sign']);
  for (const c of asking) {
    assert.equal((await board.answer(p, c, '--close', 'at-' + c.id)).state, 'sent');
    assert.ok(board.read(p).cards.find(x => x.id === c.id).waiting);
  }
  assert.equal(writes(dir).length, 3);
  assert.ok(writes(dir).every(c => c.args.includes('comment')));
  assert.ok(!calls(dir).some(c => c.args.some(a => ['resolve','close','migrate','respond'].includes(a))));
});

test('old binary, mismatched schema, changed question or closed issue stops before a write', async t => {
  const dir = room(t);
  make(dir);
  const p = await find(dir), q = board.read(p).cards[0];
  for (const [fields, more, error] of [
    [{}, { version: '1.2.9' }, /1.3/], [{}, { error: 'binary expects v75' }, /data needs an update/],
    [closed, {}, /changed/], [{ description: 'Something else?' }, {}, /changed/],
    [{ description: question.description.replace('Radio','Green') }, {}, /changed/], [{ issue_type: 'epic' }, {}, /changed/],
  ]) {
    save(dir, [{ ...question, ...fields }], more);
    await assert.rejects(board.answer(p, q, 'Radio', 'at-x'), error);
  }
  assert.deepEqual(writes(dir), []);
});

test('a refused, interrupted or partly delivered answer reports what arrived, including after restart', async t => {
  const dir = room(t);
  make(dir);
  const p = await find(dir), q = board.read(p).cards[0];
  save(dir, usual, { fail: 'refuse' });
  await assert.rejects(board.answer(p, q, 'Radio', 'at-one'), e => !e.uncertain);
  save(dir, usual, { fail: 'hang' });
  await assert.rejects(board.answer(p, q, 'Radio', 'at-two', 500), e => e.uncertain);
  save(dir, usual, { fail: 'partial' });
  const receipt = await board.answer(p, q, 'Radio', 'at-three');
  assert.equal(receipt.state, 'sent');
  assert.match(receipt.say, /still open/);
  const restarted = (await import('../../src/boards/beads.js?restart')).default;
  await restarted.find({ folders: [dir] });
  const n = calls(dir).length;
  assert.equal(restarted.arrived(p, q, 'at-three'), null);
  await until(() => restarted.arrived(p, q, 'at-three')?.state === 'sent');
  assert.equal(calls(dir).length, n + 1);
});

test('a slow first read does not keep a short command alive past discovery', t => {
  const dir = room(t);
  make(dir, usual, {}, { delay: 3000 });
  const result = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import b from './src/boards/beads.js';
    const [p] = await b.find({folders:[process.argv[1]]}, {wait:250});
    try { b.read(p); } catch (error) { console.log(error.message); }
  `, dir], { env: bd.env(), encoding: 'utf8', timeout: 1800 });
  assert.match(result, /still reading/);
});

test('a stopped or restarted server changes the stamp even without a write', async t => {
  const dir = room(t);
  make(dir, usual, { dolt_mode: 'server' });
  const port = path.join(dir, '.beads/dolt-server.port');
  fs.writeFileSync(port, '50000');
  const p = await find(dir), stamp = board.stamp(p);
  fs.unlinkSync(port);
  assert.notEqual(board.stamp(p), stamp);
});

test('project environment cannot redirect the reader to a remote server', async t => {
  const dir = room(t);
  make(dir);
  fs.writeFileSync(path.join(dir, '.beads/.env'), 'BEADS_DOLT_SERVER_HOST=remote.test\n');
  const p = await find(dir);
  assert.throws(() => board.read(p), /on this computer/);
  assert.deepEqual(calls(dir), []);
});

test('invalid rows and malformed metadata cannot expose raw errors or select another backend', async t => {
  const dir = room(t);
  make(dir, [issue('a', { dependencies: {} })]);
  const p = await find(dir);
  assert.throws(() => board.read(p), /Run bd list/);
  const redirected = room(t);
  make(redirected, [], { Backend: 'http' }); // Go accepts case-insensitive JSON field names.
  const other = await find(redirected);
  assert.throws(() => board.read(other), /on this computer/);
  assert.deepEqual(calls(redirected), []);
});

test('a sign-off in the full description stays a comment, and gate ids are never shell fragments', () => {
  const approval = issue('review', { ...human, description: 'Please approve the change.\n\nAny comments?' });
  const bad = { ...gate, id: 'boat-x && echo no' };
  const { cards } = boardOf([approval, bad, issue('task', { dependencies: [dep(bad.id)] })]);
  assert.ok(cards[0].waiting.act);
  assert.doesNotMatch(cards[1].waiting.act, /&&/);
});

// AGENTTALES_TRY_BEADS=/absolute/path/to/bd node --test test/boards/beads.test.js
const real = process.env.AGENTTALES_TRY_BEADS;
function scratch(t) {
  const dir = room(t), project = path.join(dir, 'boats');
  fs.mkdirSync(project);
  assert.ok(path.isAbsolute(real));
  for (const key in process.env) if (/^(BD_|BEADS_|GIT_)/.test(key)) delete process.env[key];
  Object.assign(process.env, { PATH: path.dirname(real) + path.delimiter + original.PATH, HOME: dir,
    GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: 'none', GIT_TERMINAL_PROMPT: '0', BD_DISABLE_METRICS: '1' });
  const run = (file, ...args) => execFileSync(file, args, { cwd: project, encoding: 'utf8', stdio: 'pipe', timeout: 30000 });
  const bd = (...args) => JSON.parse(run(real, ...args, '--json'));
  const create = (title, ...args) => bd('create', title, ...args).id;
  run('git', 'init', '-q');
  run(real, 'init', '--skip-agents', '--skip-hooks', '--non-interactive', '--prefix', 'boat');
  const version = bd('version').version, old = version.startsWith('1.0.');
  t.diagnostic('bd ' + version);
  const list = () => bd('list', '--all', '--include-gates', '--limit', '0');
  return { dir, project, run, bd, create, list, version, old };
}

test('real Beads: compare the board, follow a change, answer and read it back', { skip: !real }, async t => {
  const { dir, project, run, bd, create, list, old } = scratch(t);
  const epic = create('Hill maps', '-t', 'epic');
  const draw = create('Draw the hull', '--parent', epic);
  const paint = create('Paint it', '--parent', epic, '--deps', draw);
  const control = create('Control', '-l', 'human', '-d', question.description);
  const survey = create('Survey the pond');
  const width = create('Measure width', '--parent', survey);
  const depth = create('Measure depth', '--parent', survey);
  const first = create('Start a sketch', '--waits-for', survey, '--waits-for-gate', 'any-children');
  const all = create('Finish the map', '--waits-for', survey);
  const empty = create('Count boats', '--waits-for', draw);
  const sail = create('Sail', '--waits-for', survey);
  const g = bd('gate', 'create', '--blocks', sail, '--reason=Check the sails').id;
  run(real, 'config', 'set', 'status.custom', 'design:wip,archived:done');
  const pin = create('Reference'), archive = create('Earlier design');
  const free = create('Copy sketch', '--deps', pin);
  const held = create('Trace design', '--deps', archive);
  run(real, 'update', pin, '-s', 'pinned');
  run(real, 'update', archive, '-s', 'archived');
  const rig = create('Rig boats', '--deps', draw);
  const mast = create('Fit mast', '--parent', rig);
  const flag = create('Raise flag', '--parent', mast);
  const launch = create('Launch', '--parent', rig);
  const checks = new Map();
  for (const reason of ['Check the rigging', 'Check the weather'])
    checks.set(reason, bd('gate', 'create', '--blocks', launch, '--reason=' + reason).id);
  const season = create('Next season', '-t', 'epic');
  const race = create('Race', '--parent', season);
  const buoy = create('Float buoy', '--parent', race);
  run(real, 'update', season, '-s', 'deferred');
  const active = create('Build');
  run(real, 'update', active, '-s', 'in_progress');
  run(real, 'close', create('Fold'));
  if (!old) {
    for (const state of ['design', 'blocked', 'deferred', 'hooked']) create(state, '-s', state);
  }
  const listed = list();
  const count = bd('count').count;
  const humans = bd('human', 'list');
  const folder = path.join(project, '.beads');
  function contents() {
    return Object.fromEntries(fs.readdirSync(project, { recursive: true }).flatMap(name => {
      const file = path.join(project, name);
      return fs.statSync(file).isFile() ? [[name, createHash('sha256').update(fs.readFileSync(file)).digest('hex')]] : [];
    }));
  }
  // Make the next export due now. Older bd can export and stage on a read.
  const exportState = path.join(folder, 'export-state.json');
  if (old && fs.existsSync(exportState)) fs.renameSync(exportState, path.join(dir, 'previous-export.json'));
  const before = contents(), p = await find(project);
  if (old) assert.equal(fs.existsSync(exportState), false, 'reading triggered a JSONL export');
  const cards = () => board.read(p).cards;
  const card = id => cards().find(c => c.id === id);
  const visible = listed.filter(i => i.status !== 'pinned');
  assert.deepEqual(cards().map(c => c.id).sort(), visible.map(i => i.id).sort());
  assert.equal(count, listed.length);
  assert.deepEqual(humans.map(i => i.id), [control]);
  assert.equal(card(paint).group, 'Hill maps');
  assert.deepEqual(card(paint).after, ['Draw the hull']);
  assert.equal(card(active).state, 'doing');
  assert.equal(card(control).waiting.choices[0].text, 'Radio');
  assert.equal(card(g).waiting, null);
  const checkReady = () => {
    const ready = new Set(bd('ready', '--limit', '0').map(i => i.id));
    for (const id of [first, all, empty, sail, free, held, rig, mast, launch, buoy])
      assert.equal(!card(id).after, ready.has(id), card(id).title);
    // 1.0.4 only passes blockers down one level. Follow the newer versions.
    assert.equal(!card(flag).after, ready.has(mast));
    if (!old) assert.equal(!card(flag).after, ready.has(flag));
    for (const id of checks.values()) assert.equal(!!card(id).waiting, ready.has(mast));
  };
  if (!old) assert.equal(cards().find(c => c.title === 'design').state, 'doing');
  assert.deepEqual(contents(), before);
  const stamp = board.stamp(p);
  await wait(400);
  assert.equal(board.stamp(p), stamp);
  checkReady();
  for (const child of [width, depth]) {
    run(real, 'close', child);
    await until(() => { board.stamp(p); return card(child).state === 'done'; }, 8000);
    checkReady();
    if (child === width) assert.equal(card(g).waiting, null);
  }
  assert.equal(card(survey).state, 'todo');
  assert.deepEqual(card(sail).after, ['your sign-off']);
  assert.equal(card(g).waiting.text, 'Check the sails');
  run(real, 'close', draw);
  await until(() => { board.stamp(p); return card(draw).state === 'done'; }, 8000);
  assert.equal(card(paint).after, undefined);
  checkReady();
  assert.deepEqual(card(launch).after, ['your sign-off']);
  for (const [text, id] of checks) {
    const { waiting, title } = card(id);
    assert.equal(waiting.text, text);
    assert.ok(waiting.act.includes('bd gate resolve ' + id + ' '));
    checks.delete(text);
    run(real, 'gate', 'resolve', id);
    await until(() => { board.stamp(p); return card(id).state === 'done'; }, 8000);
    assert.equal(card(id).waiting, null);
    assert.equal(card(id).title, title);
    assert.equal(bd('ready', '--limit', '0').some(i => i.id === launch), checks.size === 0);
  }
  if (old) return;

  const { post } = await page(t, project);
  const reply = await post(control, 'Radio');
  assert.equal(reply.state, 'sent', JSON.stringify(reply));
  const [answered] = bd('show', '--include-comments', control);
  assert.equal(answered.status, 'closed');
  assert.ok(answered.comments.some(c => c.text.includes('Radio') && c.text.includes(reply.ref)));
  assert.equal((await post(g, 'Check the ropes')).state, 'sent');
  const [commented] = bd('show', '--include-comments', g);
  assert.equal(commented.status, 'open');
  assert.ok(commented.comments.some(c => c.text.includes('Check the ropes')));
  const feedback = await post(null, 'Try a second sail');
  assert.equal(feedback.state, 'sent', JSON.stringify(feedback));
  assert.ok(!bd('ready').some(i => i.description?.includes(feedback.ref)));
  assert.ok(bd('list', '--all').some(i => i.status === 'deferred' && i.description?.includes(feedback.ref)));

  let connections = 0;
  const server = createServer(socket => { connections++; socket.destroy(); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const port = server.address().port;
  fs.writeFileSync(path.join(folder, '.env'), 'BEADS_DOLT_SERVER_HOST=127.0.0.1\nBEADS_DOLT_SERVER_PORT=' + port + '\n');
  fs.appendFileSync(path.join(folder, 'config.yaml'), '\ndolt.host: 127.0.0.1\ndolt.port: ' + port + '\n');
  const again = (await import('../../src/boards/beads.js?listener')).default;
  await again.find({ folders: [project] });
  assert.equal(again.read(p).cards.length, visible.length + 1);
  assert.equal(connections, 0);

  // These settings can override embedded metadata. Give the project a different
  // loopback address. Only a pinned IPv4 host reaches our disposable listener.
  const pinned = [];
  for (const [name, env, yaml] of [
    ['server', 'BEADS_DOLT_SERVER_MODE=1', ''],
    ['shared', 'BEADS_DOLT_SHARED_SERVER=1', ''],
    ['yaml', '', 'dolt.shared-server: true'],
  ]) {
    fs.writeFileSync(path.join(folder, '.env'), env + '\n');
    fs.writeFileSync(path.join(folder, 'config.yaml'), `dolt.host: "::1"\ndolt.port: ${port}\n${yaml}\n`);
    connections = 0;
    const reader = (await import('../../src/boards/beads.js?mode=' + name)).default;
    await reader.find({ folders: [project] });
    if (connections) pinned.push(name);
  }
  assert.deepEqual(pinned, ['server', 'shared', 'yaml']);
});

test('real Beads: no-history blockers, wisp gates, temporary questions and messages', { skip: !real }, async t => {
  const { project, run, bd, create, old } = scratch(t);
  const kept = create('Measure the pond', '--no-history');
  const sail = create('Sail', '--deps', kept);
  const message = create('Choose a hull', '-t', 'message', '-l', 'human', '-d', 'Which hull?');
  const cut = create('Cut the hull', '--deps', message);
  const note = create('Crew update', '-t', 'message');
  const q = create('Hull colour', '--ephemeral', '-l', 'human', '-d', 'Which colour?');
  let gateId, spike;
  // On 1.0.4 mol wisp creates only the root, without the formula steps.
  if (!old) {
    run(real, 'config', 'set', 'types.infra', 'agent,role,message,spike');
    spike = create('Try a keel', '-t', 'spike');
    const dir = path.join(project, '.beads/formulas');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'launch.formula.json'), JSON.stringify({
      formula: 'launch', version: 1, type: 'workflow', phase: 'vapor', description: 'Launch',
      steps: [{ id: 'rig', title: 'Rig' },
        { id: 'check', title: 'Check', type: 'gate', gate: { type: 'human' }, needs: ['rig'] },
        { id: 'race', title: 'Race', needs: ['check'] }],
    }));
    run(real, 'mol', 'wisp', 'launch');
    const rows = bd('list', '--all', '--include-gates', '--include-infra', '--limit', '0');
    const check = rows.find(i => i.title === 'Check');
    gateId = rows.find(i => i.await_type === 'human').id;
    run(real, 'close', rows.find(i => i.title === 'Rig').id);
    if (check.issue_type !== 'gate') run(real, 'close', check.id);
    assert.ok(bd('gate', 'list').some(i => i.id === gateId));
    // 1.0.4 lists the dependency but offers Sail instead of its blocker.
    assert.ok(bd('ready').some(i => i.id === kept));
  }
  const humans = bd('human', 'list').map(i => i.id).sort();
  assert.deepEqual(humans, [q, message].sort());
  const p = await find(project);
  const card = id => board.read(p).cards.find(c => c.id === id);
  assert.deepEqual(card(sail).after, ['Measure the pond']);
  assert.equal(card(kept).state, 'todo');
  assert.equal(card(q).waiting.text, 'Which colour?');
  if (!old) assert.equal(card(spike)?.title, 'Try a keel');
  assert.deepEqual(card(cut).after, ['Choose a hull']);
  assert.equal(card(note), undefined);
  assert.deepEqual(board.read(p).cards.filter(c => c.waiting && !c.waiting.act).map(c => c.id).sort(), humans);
  assert.equal(card(message).waiting.text, 'Which hull?');
  if (old) return;
  assert.ok(card(gateId).waiting.act.includes(gateId));
  const { post } = await page(t, project);
  assert.equal((await post(message, 'Flat')).state, 'sent');
  assert.equal(bd('show', message)[0].status, 'closed');
  assert.equal(card(cut).after, undefined);
  assert.equal((await post(q, 'Blue')).state, 'sent');
  assert.equal(bd('show', q)[0].status, 'closed');
  run(real, 'gate', 'resolve', gateId);
  await until(() => { board.stamp(p); return card(gateId).state === 'done'; }, 8000);
  assert.equal(card(gateId).waiting, null);
});

for (const last of [true, false]) test('real Beads: pour a formula with approval ' + (last ? 'last' : 'before a race'), { skip: !real }, t => {
  const { project, run, list, bd, old } = scratch(t);
  if (old) return t.skip('Read trial only on 1.0');
  const approve = { id: 'approve', title: 'Prepare for approval', type: 'gate', gate: { type: 'human' } };
  const steps = last ? [{ id: 'rig', title: 'Rig' }, { ...approve, needs: ['rig'] }]
    : [approve, { id: 'race', title: 'Race', needs: ['approve'] }];
  const dir = path.join(project, '.beads/formulas');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'regatta.formula.json'), JSON.stringify({
    formula: 'regatta', version: 1, type: 'workflow', description: 'Regatta', steps,
  }));
  run(real, 'mol', 'pour', 'regatta');
  const issues = list();
  const molecule = issues.find(i => i.issue_type === 'molecule');
  const prep = issues.find(i => i.title === approve.title);
  const g = issues.find(i => i.await_type === 'human');
  const card = i => boardOf(list()).cards.find(c => c.id === i.id);
  const step = prep.issue_type === 'gate'; // On 1.3 an agent closes this after approval.
  if (last || !step) assert.equal(card(g).waiting, null);
  if (last) run(real, 'close', issues.find(i => i.title === 'Rig').id);
  if (!step) run(real, 'close', prep.id);
  assert.ok(card(g).waiting.act.includes(g.id));
  assert.equal(card(molecule).state, 'todo');
  run(real, 'gate', 'resolve', g.id);
  assert.equal(card(g).state, 'done');
  if (step) run(real, 'close', prep.id);
  if (!last) {
    const race = issues.find(i => i.title === 'Race');
    assert.ok(bd('ready').some(i => i.id === race.id));
    run(real, 'close', race.id);
  }
  if (card(molecule).state !== 'done') run(real, 'close', molecule.id);
  assert.equal(card(molecule).state, 'done');
});

test('real Beads: play 20 families against bd ready', { skip: !real }, t => {
  const { dir, run, bd, list, old, version } = scratch(t);
  if (old) return t.skip('Read trial only on 1.0');
  const seed = 37, input = path.join(dir, 'issues.jsonl');
  run(real, 'config', 'set', 'status.custom', 'archived:done,iced:frozen');
  fs.writeFileSync(input, families(seed, 20).map(i => JSON.stringify(i)).join('\n'));
  run(real, 'import', input);
  const ready = () => new Set(bd('ready', '--limit', '0').map(i => i.id));
  function close(ids, force = false) {
    if (!ids.length) return;
    try { run(real, 'close', ...ids, ...(force ? ['--force'] : [])); }
    catch (error) {
      if (force || !/open child|block/i.test(error.stderr + error.stdout)) throw error;
    }
  }
  const differences = new Set();
  let issues = list();
  assert.equal(issues.length, 140);
  for (;;) {
    const cards = new Map(boardOf(issues, categories).cards.map(c => [c.id, c]));
    const free = ready(), steps = [], asks = [], left = [], parents = new Set();
    const parent = i => i.parent || i.dependencies?.find(d => d.type === 'parent-child')?.depends_on_id;
    for (const i of issues) {
      const card = cards.get(i.id);
      if (!['closed', 'pinned'].includes(i.status)) parents.add(parent(i));
      if (i.await_type === 'human') {
        assert.ok(card, i.id);
        if (card.waiting) asks.push(i.id);
        else if (i.status === 'open') left.push(i.id);
      } else if (i.status === 'open') {
        if (i.issue_type === 'gate') {
          if (!card.after) steps.push(i.id);
        } else if (!card.after !== free.has(i.id)) {
          // Follow 1.5. Older versions let direct children of deferred
          // issues start. On 1.3 group 11's epic holds its own child.
          const above = issues.find(row => row.id === parent(i));
          if (/^1\.[34]\./.test(version) && above?.status === 'deferred' &&
            card.after?.length === 1 && card.after[0] === above.title)
            differences.add('a deferred parent lets its child start');
          else if (version.startsWith('1.3.') && i.id === 'boat-c11x3' && !card.after)
            differences.add('a waits-for edge holds the child it needs');
          else assert.fail('seed ' + seed + ' ' + i.id + ' on ' + version);
        }
      }
    }
    const before = issues.filter(i => i.status === 'closed').length;
    const work = [...free, ...steps].filter(id => !parents.has(id));
    if (work.length) {
      close(work);
      issues = list();
      if (issues.filter(i => i.status === 'closed').length > before) continue;
    }
    if (!asks.length) {
      // A gate may itself release another gate.
      let remaining = left;
      while (remaining.length) {
        close(remaining);
        const open = list().filter(i => remaining.includes(i.id) && i.status === 'open');
        if (open.length === remaining.length) break;
        remaining = open.map(i => i.id);
      }
      for (const difference of differences) t.diagnostic(version + ' ' + difference);
      assert.deepEqual(ready(), free, 'unasked gates released work');
      break;
    }
    close(asks, true);
    issues = list();
    assert.ok(issues.filter(i => i.status === 'closed').length > before);
  }
});

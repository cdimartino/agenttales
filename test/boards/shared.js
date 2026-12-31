/** Tests for every board. The five makers described in docs/boards.md supply only made-up data. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { room } from '../help.js';

const words = x => typeof x === 'string' && !!x.trim();
const show = x => typeof x === 'string' ? `“${x}”` : JSON.stringify(x);

export function mistakes(board, project, result) {
  if (result?.then) return ['read() gave a promise. It must give the board at once. See “When the tool is slow” in docs/boards.md.'];
  const errors = [], ids = new Set();
  function check(where, object, key, ok, fix) {
    if (!ok) errors.push(`${where}: ${key} is ${show(object?.[key])}. ${fix}.`);
  }
  function links(where, object) {
    const items = object?.links;
    if (items === undefined) return;
    check(where, object, 'links', Array.isArray(items), 'Use a list of links');
    if (Array.isArray(items)) for (const link of items) {
      check(where, link, 'label', words(link?.label), 'Give the link a label');
      check(where, link, 'url', words(link?.url) && /^https?:\/\//i.test(link.url) && URL.canParse(link.url), 'Use an http or https link');
    }
  }
  function date(where, object, key) {
    const v = object[key];
    check(where, object, key, v == null || words(v) && Number.isFinite(Date.parse(v)), 'Use a date or leave it out');
  }
  links(project.name, project);
  const where = board.name + ' read()';
  check(where, result, 'steps', Array.isArray(result?.steps) && result.steps.every(words), 'Give a list of step names');
  check(where, result, 'ideas', Number.isFinite(result?.ideas), 'Give the number of ideas');
  check(where, result, 'cards', Array.isArray(result?.cards), 'Give a list of cards');
  if (!Array.isArray(result?.cards)) return errors;
  for (const [index, c] of result.cards.entries()) {
    const at = `Card ${index + 1}` + (words(c?.title) ? ` (“${c.title}”)` : '');
    if (!c || typeof c !== 'object') { errors.push(`${at} is ${show(c)}. Give a card object.`); continue; }
    const field = (key, ok, fix) => check(at, c, key, ok, fix);
    field('id', typeof c.id === 'string' && (words(c.id) || c.state === 'planned'), 'Give a string id, empty only for planned work');
    if (c.id) {
      field('id', !ids.has(c.id), 'Give each card a different id');
      ids.add(c.id);
    }
    field('title', words(c.title), 'Give the card a title');
    field('state', ['done', 'doing', 'todo', 'planned'].includes(c.state), 'Use done, doing, todo or planned');
    field('working', typeof c.working === 'boolean', 'Use true or false');
    for (const key of ['group', 'step', 'summary']) field(key, typeof c[key] === 'string', 'Use words or an empty string');
    if (c.state === 'doing' && !c.waiting)
      field('step', Array.isArray(result.steps) && result.steps.includes(c.step), 'Choose a name in steps');
    date(at, c, 'startedAt');
    date(at, c, 'finishedAt');
    links(at, c);
    const w = c.waiting;
    field('waiting', w === null || words(w?.text), 'Give null or a question with text');
    if (w) {
      field('waiting', !c.working && !['done', 'planned'].includes(c.state), 'Use null while working, done or planned');
      date(at, w, 'since');
      links(at, w);
      if (w.choices !== undefined) {
        check(at, w, 'choices', Array.isArray(w.choices) && w.choices.every(x => words(x?.text) && typeof x.recommended === 'boolean'),
          'Give a list with text and recommended (true or false) for each choice');
        if (w.act) check(at, w, 'choices', w.choices?.length === 0, 'Leave out choices for a board action');
      }
    }
    check(at, c.evidence, 'files', Array.isArray(c.evidence?.files) &&
      c.evidence.files.every(x => words(x?.file) && path.isAbsolute(x.file)), 'Give evidence.files as a list of absolute file paths');
  }
  return errors;
}

function snapshot(dir) {
  const result = {};
  function visit(parent) {
    for (const name of fs.readdirSync(parent)) {
      if (parent === dir && name === 'home') continue;
      const file = path.join(parent, name), s = fs.lstatSync(file);
      result[path.relative(dir, file)] = [s.size, s.mtimeMs, s.isFile() ? fs.readFileSync(file) : s.isSymbolicLink() ? fs.readlinkSync(file) : null];
      if (s.isDirectory()) visit(file);
    }
  }
  visit(dir);
  return result;
}

function plain(run, dir, optional = false) {
  try { run(); }
  catch (e) {
    const m = e?.message;
    assert.ok(e instanceof Error && m.length >= 10 && m.length <= 200 && !m.includes(dir) &&
      !/[\r\n]|\.$|ENOENT:|undefined|\[object|Cannot read|is not a function|argument must be|Unexpected (token|end)|not a database/i.test(m),
      `Got “${m}”. Say what is wrong and what the person can do, in one line without a final full stop.`);
    return;
  }
  if (!optional) assert.fail('read() hid a broken board. Throw an Error explaining what went wrong.');
}

export function shared(board, made, { readMs = 3000, stampMs = 300 } = {}) {
  const check = (what, run) => test(`${board.name}: ${what}`, async t => run(room(t), t));
  const config = made.config || (dir => ({ folders: [dir], projects: {} }));
  async function find(dir) {
    const projects = await board.find(await config(dir));
    assert.ok(Array.isArray(projects) && projects.length, 'find() must give a list with the made-up project');
    return projects;
  }
  async function usual(dir) { await made.usual(dir); return (await find(dir))[0]; }
  function shape(p, b) {
    const errors = mistakes(board, p, b);
    assert.equal(errors.length, 0, errors.join('\n'));
  }

  check('parts', async () => {
    assert.match(board.id, /^[a-z0-9]+$/);
    assert.equal((await import(`../../src/boards/${board.id}.js`)).default, board, 'Name the board file after its id');
    assert.ok(words(board.name));
    for (const key of ['find', 'read', 'stamp']) assert.equal(typeof board[key], 'function', 'Give the board ' + key + '()');
    if (['canAnswer', 'answer', 'arrived', 'goes'].some(key => key in board))
      assert.ok(board.canAnswer === true && typeof board.answer === 'function' && typeof board.arrived === 'function' &&
        words(board.goes?.card) && words(board.goes?.feedback), 'Give canAnswer, answer(), arrived() and goes together');
  });
  check('no projects yet', async () => assert.deepEqual(await board.find({ folders: [], projects: {} }), []));
  check('stable projects', async dir => {
    await made.usual(dir);
    const projects = await find(dir), keys = projects.map(p => p.key);
    assert.deepEqual((await find(dir)).map(p => p.key), keys);
    assert.equal(new Set(keys).size, keys.length, 'Give each project a different key');
    for (const p of projects) {
      assert.ok(p.key.startsWith(board.id + ':') && words(p.name) && (p.path === null || words(p.path) && path.isAbsolute(p.path)),
        'Give each project a key starting with the board id and a colon, a name and an absolute path or null');
    }
  });
  check('cards', async dir => {
    const p = await usual(dir), b = board.read(p);
    shape(p, b);
    for (const state of ['done', 'doing', 'todo']) assert.ok(b.cards.some(c => c.state === state), 'Include a ' + state + ' card in usual');
  });
  check('stamp', async dir => {
    const p = await usual(dir), before = board.stamp(p);
    assert.equal(typeof before, 'string', 'stamp() must give a string at once');
    assert.equal(board.stamp(p), before);
    await made.change(dir);
    assert.notEqual(board.stamp(p), before, 'stamp() stayed the same. Change it when a card changes.');
    await made.idle?.();
  });
  check('read only', async dir => {
    await made.usual(dir);
    const before = snapshot(dir);
    board.detects?.(dir);
    const [p] = await find(dir);
    board.stamp(p);
    const b = board.read(p);
    board.arrived?.(p, b.cards[0], 'at-missing');
    // A receipt check can still hold the project as its working directory.
    await made.idle?.();
    assert.deepEqual(snapshot(dir), before, 'Reading changed project files. Open them read only.');
  });
  check('empty', async dir => {
    await made.empty(dir);
    const [p] = await find(dir), b = board.read(p);
    shape(p, b);
    assert.deepEqual(b.cards, []);
  });
  check('5,000 cards', async (dir, t) => {
    await made.huge(dir, 5000);
    const [p] = await find(dir);
    for (const [key, limit] of [['read', readMs], ['stamp', stampMs]]) {
      let best = Infinity, result;
      for (let i = 0; i < 3; i++) {
        const start = performance.now();
        result = board[key](p);
        best = Math.min(best, performance.now() - start);
      }
      t.diagnostic(`${key} best of three: ${best.toFixed(1)} ms`);
      assert.ok(best < limit, `${key}() took too long. Keep it under ${limit} ms for 5,000 cards.`);
      if (key === 'read') { shape(p, result); assert.equal(result.cards.length, 5000); }
    }
  });
  for (const how of ['broken', 'gone']) check(how, async dir => {
    const p = await usual(dir);
    if (how === 'broken') await made.broken(dir);
    else for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name), { recursive: true });
    plain(() => board.stamp(p), dir, true);
    plain(() => board.read(p), dir);
  });
  if (board.canAnswer) check('no answer yet', async dir => {
    const p = await usual(dir);
    assert.equal(board.arrived(p, board.read(p).cards[0], 'at-missing'), null);
    assert.equal(board.arrived(p, null, 'at-missing'), null);
    await made.idle?.();
  });
}

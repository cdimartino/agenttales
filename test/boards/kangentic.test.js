import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findProjects } from '../../src/boards/index.js';
import { ago, kangentic, room } from '../help.js';

const none = { projects: {}, folders: [] };
test('Kangentic: states, waiting, planned work and links', async t => {
  const d = room(t), { db } = kangentic(d), before = fs.readFileSync(path.join(d, 'kangentic/projects/p1.db'));
  const { projects: [p], problems } = await findProjects(none); assert.deepEqual(problems, []); assert.equal(p.slug, 'lamp-shop');
  const b = p.board.read(p), c = Object.fromEntries(b.cards.map(c => [c.id || c.title, c]));
  assert.deepEqual(b.steps, ['Executing', 'Review']); assert.equal(b.cards.length, 7, 'dropped work is left out');
  assert.equal(c[1].state, 'done'); assert.equal(c[1].title, 'A brighter lamp'); assert.equal(c[1].group, 'Better lamps'); assert.equal(c[1].links[0].url, 'https://github.com/example/lamps/pull/4');
  assert.equal(c[3].working, true); assert.equal(c[3].waiting, null, 'a working agent is never waiting');
  assert.equal(c[4].waiting.text, 'Radio or infrared?'); assert.match(c[5].waiting.text, /Sign-off/);
  assert.equal(c['Solar lamps'].state, 'planned'); assert.equal(c[6].group, 'Next season', 'a planned card that exists is not counted twice');
  assert.deepEqual(fs.readFileSync(path.join(d, 'kangentic/projects/p1.db')), before, 'the board is not changed'); db.close();
});
test('Kangentic: words from before the card moved are not a question', async t => {
  const { db } = kangentic(room(t)); db.prepare("insert into task_moves values('a4',?)").run(ago(5));
  const { projects: [p] } = await findProjects(none); assert.equal(p.board.read(p).cards.find(c => c.id === '4').waiting, null); db.close();
});
test('Kangentic: a changed database is explained, and a missing extra table is lived with', async t => {
  const { db } = kangentic(room(t)), { projects: [p] } = await findProjects(none);
  db.exec('drop table memory_task_summaries; drop table task_moves; drop table workflows'); assert.equal(p.board.read(p).cards.length, 6);
  db.exec('alter table tasks rename column title to name'); assert.throws(() => p.board.read(p), /Please update AgentTales/); db.close();
});

import board from '../../src/boards/kangentic.js';
import { shared } from './shared.js';

import { DatabaseSync } from 'node:sqlite';
const database = dir => path.join(dir, 'kangentic/projects/p1.db');
function fill(dir, n) {
  const { db } = kangentic(dir);
  db.exec('delete from tasks; delete from workflows; begin');
  const add = db.prepare("insert into tasks(id,display_id,title,swimlane_id) values(?,?,?,'d')");
  for (let i = 0; i < n; i++) add.run(String(i), i, 'Task ' + i);
  db.exec('commit');
  db.close();
}
shared(board, {
  empty: dir => fill(dir, 0), usual: dir => kangentic(dir).db.close(), huge: fill,
  change(dir) {
    const db = new DatabaseSync(database(dir));
    db.exec("update tasks set title='Changed' where id='a1'");
    db.close();
  },
  broken: dir => fs.writeFileSync(database(dir), 'damaged board'),
});

test('a damaged project index is explained', t => {
  const d = room(t);
  fs.mkdirSync(path.join(d, 'kangentic'));
  fs.writeFileSync(path.join(d, 'kangentic/index.db'), 'damaged');
  assert.throws(() => board.find(none), /damaged/);
});

test('Kangentic: only a final plan marker asks for approval', t => {
  const { db } = kangentic(room(t));
  const read = words => {
    db.prepare("update memory_chunks set text=? where task_id='a4'").run('Assistant: ' + words);
    return board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting;
  };
  assert.equal(read('LAMP_PLAN_PENDING\nFinished.'), null);
  const plan = read('Choices:\n- Brass\n- Copper\n\nLAMP_PLAN_PENDING\n');
  assert.equal(plan?.text, 'Its plan is ready and waits for your approval.');
  assert.match(plan.act, /card 4/);
  assert.deepEqual(plan.choices, []);
});

test('Kangentic: a waiting label works before work starts and after it stops', t => {
  const { db } = kangentic(room(t));
  const read = () => Object.fromEntries(board.read({ id: 'p1' }).cards.map(c => [c.id, c.waiting]));
  assert.equal(read()[6], null);
  db.exec('alter table tasks add column labels text');
  for (const labels of [null, '{', '42', '[1]', '["waiting for #12"]', '["waiting: card #2"]', '["needs-signoff","blocked"]']) {
    db.prepare('update tasks set labels=?').run(labels);
    assert.equal(read()[6], null, labels);
  }
  db.exec(`update tasks set labels='[1,"waiting for Ann"]'`);
  const cards = read();
  assert.equal(cards[6]?.text, 'Its label says “waiting for Ann”.');
  assert.match(cards[6].act, /card 6/);
  assert.deepEqual(cards[6].choices, []);
  assert.equal(cards[4].text, 'Radio or infrared?');
  for (const id of ['1', '3', '']) assert.equal(cards[id], null);
  db.exec(`delete from memory_chunks;
    update tasks set labels='["waiting: samples"]', description='Intro

## Waiting

Try the **two** [shades](sample.md).

Details.' where id='a4';
    update tasks set description='**Waiting for Ann:** bring the samples.' where id='a6'`);
  assert.equal(read()[4]?.text, 'Try the two shades.');
  assert.equal(read()[6].text, 'Waiting for Ann: bring the samples.');
  db.prepare("update tasks set description=? where id='a6'").run('**Waiting** ' + 'a'.repeat(500));
  assert.equal(read()[6].text.length, 300);
});

test('Kangentic: show two distinct recent agent links with their actual hosts', t => {
  const { db } = kangentic(room(t));
  db.exec("update tasks set pr_url='https://example.test/pull/2' where id='a4'");
  const read = words => {
    db.prepare("update memory_chunks set text=? where task_id='a4'").run('Assistant: ' + words + '\nNeeds you: Which?');
    return board.read({ id: 'p1' }).cards.find(c => c.id === '4').waiting.links;
  };
  assert.deepEqual(read('https://old.test/ ' + 'x'.repeat(1500) +
    ' javascript:bad http://else.test/ http://localhost.bad/ https://example.test/pull/2 https://a:b@secret.test/ ' +
    '[review](https://review.test/a). https://review.test/a http://localhost:8080/ https://third.test/'), [
    { label: 'Open the agent’s link (review.test)', url: 'https://review.test/a' },
    { label: 'Open the agent’s link (localhost:8080)', url: 'http://localhost:8080/' },
  ]);
  assert.equal(read('http://127.0.0.1:8000/')[0].url, 'http://127.0.0.1:8000/');
});

test('Kangentic: labels do not turn a dependency or a live session into a request', t => {
  const { db } = kangentic(room(t));
  db.exec(`alter table tasks add column labels text;
    update tasks set labels='["waiting for card 12"]' where id='a6';
    update tasks set swimlane_id='t' where id='a3'`);
  const read = () => board.read({ id: 'p1' }).cards;
  const before = read().find(c => c.id === '3');
  db.exec(`update tasks set labels='["waiting for Ann"]' where id='a3'`);
  const cards = read();
  assert.deepEqual(cards.find(c => c.id === '3'), before, 'a label on an active session cannot change the board counts');
  assert.equal(cards.find(c => c.id === '6').waiting, null);
});

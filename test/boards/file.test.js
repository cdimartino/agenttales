import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findProjects } from '../../src/boards/index.js';
import { room } from '../help.js';

const none = { projects: {}, folders: [] };
test('agenttales.json: says what is wrong, and never reaches outside its folder', async t => {
  const f = path.join(room(t), 'p'), w = v => fs.writeFileSync(path.join(f, 'agenttales.json'), JSON.stringify(v)); fs.mkdirSync(f); w({ name: 'P', cards: [{ id: 1, title: 'a', state: 'finished' }] });
  const { projects: [p] } = await findProjects({ ...none, folders: [f] }); assert.throws(() => p.board.read(p), /Card 1 needs a state/);
  fs.writeFileSync(path.join(f, 'ok.png'), 'inside');
  fs.writeFileSync(path.join(f, '../secret.png'), 'outside');
  w({ ideas: 3, cards: [{ id: 1, title: 'a', state: 'done', pictures: ['../secret.png', 'missing.png', 'ok.png'] }] }); assert.deepEqual(p.board.read(p).cards[0].evidence.files.map(x => path.basename(x.file)), ['ok.png']);
  assert.equal(p.board.read(p).ideas, 3);
});

import board from '../../src/boards/file.js';
import { shared } from './shared.js';

const write = (dir, value) => fs.writeFileSync(path.join(dir, 'agenttales.json'), value);
const fill = (dir, count) => write(dir, JSON.stringify({ steps: ['Build'], cards: Array.from({ length: count }, (_, i) =>
  ({ id: i, state: ['done', 'doing', 'todo'][i % 3], step: 'Build', waiting: i === 1 ? 'Which?' : null })) }));
shared(board, {
  empty: dir => fill(dir, 0), usual: dir => fill(dir, 3), huge: fill, change: dir => fill(dir, 4),
  broken: dir => write(dir, '{"cards": ['),
});

test('bad JSON or missing fields point to the repair', t => {
  const dir = room(t);
  for (const [text, why] of [['null', /object/], ['[]', /object/], ['{"cards":[null]}', /Card 1/],
    ['{"cards":{} }', /list.*cards/], ['{"cards":[],"steps":1}', /list.*steps/], ['{\n  bad}', /JSON/]]) {
    write(dir, text);
    const [p] = board.find({ folders: [dir] });
    assert.throws(() => board.read(p), why);
  }
});

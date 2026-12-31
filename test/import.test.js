import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findProjects } from '../src/boards/index.js';
import * as importer from '../src/import.js';
import { collect, load, save, TYPES } from '../src/shipped.js';
import { PNG, cli, kangentic, room } from './help.js';

test('the final check restores a choice lost while the automatic search was running', async t => {
  const { db } = kangentic(room(t));
  t.after(() => db.close());
  const { projects: [p] } = await findProjects({ projects: {}, folders: [] });
  const search = collect(p, p.board.read(p).cards.filter(c => c.id === '1'));
  const entry = { import: 'chosen', text: 'By hand', media: [], auto: false };
  save(p.key, '1', entry);
  await search;
  importer.verify(p, [{ id: '1', entry }]);
  assert.deepEqual(load(p.key)[1], entry);
});

function folder(t) {
  const d = room(t), root = path.join(d, 'old'), dir = path.join(root, 'lamps');
  fs.mkdirSync(dir, { recursive: true });
  const write = (pieces, file = 'lamps.json') => fs.writeFileSync(path.join(root, file), JSON.stringify(pieces));
  const cards = ['1', '2', '3', 'A'].map(id => ({ id, state: id === '3' ? 'doing' : 'done' }));
  const project = { key: 'lamp', name: 'Lamp Shop', slug: 'lamp-shop', path: '/shop/lamps', board: { read: () => ({ cards }) } };
  const read = (projects = [project], as) => importer.plan(root, projects, { as }).files;
  const outside = path.join(d, 'secret.png');
  fs.writeFileSync(outside, PNG(900, 700));
  return { d, root, dir, write, read, project, outside };
}

const pics = (...names) => ({ pics: names.map(file => ({ file })) });
function refused(f, names, reason) {
  f.write({ 1: pics(...names) });
  const [file] = f.read(), [piece] = file.pieces;
  assert.equal(piece.state, 'out');
  assert.deepEqual(piece.left.map(x => x.file), names);
  for (const x of piece.left) assert.match(x.why, reason);
  importer.apply({ root: f.root, files: [file] });
  assert.ok(!fs.existsSync(process.env.AGENTTALES_HOME));
}

test('rejects traversal and foreign path syntax, even if a path would lead back inside', t => {
  const f = folder(t);
  fs.mkdirSync(path.join(f.dir, 'a'));
  refused(f, ['../secret.png', '../../secret.png', f.outside, 'a/../../x.png', 'a/../x.png',
    '..\\secret.png', 'C:/secret.png', 'x\0.png'], /path/);
});

test('refuses linked pictures, enclosing directories, project folders and JSON', t => {
  const f = folder(t);
  try {
    fs.symlinkSync(f.outside, path.join(f.dir, 'link.png'));
    fs.symlinkSync(f.d, path.join(f.dir, 'nested'), 'dir');
    fs.symlinkSync(f.outside, path.join(f.root, 'other.json'));
    fs.linkSync(f.outside, path.join(f.dir, 'hard.png'));
    refused(f, ['link.png', 'nested/secret.png', 'hard.png'], /link/);
    assert.match(f.read()[1].why, /link/);
    fs.renameSync(f.dir, f.dir + '-real');
    fs.symlinkSync(f.d, f.dir, 'dir');
    refused(f, ['secret.png'], /link/);
  } catch (e) {
    if (process.platform === 'win32' && e.code === 'EPERM') return t.skip('No permission to create links');
    throw e;
  }
});

test('checks both size limits before reading', t => {
  const f = folder(t), big = path.join(f.dir, 'big.png');
  fs.writeFileSync(big, PNG(400, 300));
  fs.truncateSync(big, 100e6 + 1);
  f.write({}, 'other.json');
  fs.truncateSync(path.join(f.root, 'other.json'), 10e6 + 1);
  refused(f, ['big.png'], /100 MB/);
  assert.match(f.read()[1].why, /10 MB/);
});

test('a file swapped between inspection and opening is refused', t => {
  const f = folder(t), file = path.join(f.dir, 'lamp.png');
  fs.writeFileSync(file, PNG(400, 300));
  const open = fs.openSync;
  t.mock.method(fs, 'openSync', (name, ...args) => {
    if (name === file) {
      fs.renameSync(file, file + '.original');
      fs.renameSync(f.outside, file);
    }
    return open(name, ...args);
  });
  refused(f, ['lamp.png'], /file changed/);
});

test('checks signatures as well as the supported extensions and file kind', t => {
  const f = folder(t);
  for (const name of ['text.png', 'drawing.svg', 'x.html']) fs.writeFileSync(path.join(f.dir, name), '<html>');
  fs.mkdirSync(path.join(f.dir, 'dir.png'));
  refused(f, ['text.png', 'drawing.svg', 'x.html', 'dir.png'], /signature|PNG|supported|plain file/);
  const samples = { png: PNG(400, 300), jpg: '\xff\xd8\xff', jpeg: '\xff\xd8\xff', webp: 'RIFF0000WEBP',
    gif: 'GIF89a', avif: '0000ftypavif', mp4: '0000ftypisom', webm: '\x1a\x45\xdf\xa3', mov: '0000moov',
    mp3: 'ID3', flac: 'fLaC', wav: 'RIFF0000WAVE' };
  const names = Object.keys(TYPES).map(ext => 'sample' + ext);
  for (const name of names) fs.writeFileSync(path.join(f.dir, name), samples[name.slice(7)], 'latin1');
  f.write({ 1: pics(...names) });
  const [piece] = f.read()[0].pieces;
  assert.deepEqual(piece.left, []);
  assert.equal(piece.pics.length, names.length);
});

test('Unicode filenames match the right project even when both slugs fall back to project', async t => {
  const { saveConfig } = await import('../src/config.js');
  const { d, root, write } = folder(t);
  const board = (dir, name) => {
    const dest = path.join(d, dir);
    fs.mkdirSync(dest);
    fs.writeFileSync(path.join(dest, 'agenttales.json'), JSON.stringify({ name, cards: [{ id: '1', state: 'done' }] }));
    return dest;
  };
  const ship = board('ship', '船'), lamp = board('lamp', 'ランプ');
  const run = () => cli(['import', root, '--yes']);
  write({ 1: { text: 'Brighter' } }, 'ランプ.json');
  saveConfig({ folders: [ship] });
  assert.match(run().out, /fits no project/);
  assert.deepEqual(load('file:' + ship), {});
  saveConfig({ folders: [ship, lamp] });
  assert.match(run().out, /Brought in 1 piece/);
  assert.equal(load('file:' + lamp)[1].text, 'Brighter');
  assert.deepEqual(load('file:' + ship), {});
});

test('shared digits and punctuation alone cannot identify a project', t => {
  const { write, project, read } = folder(t);
  write({ 1: {} }, 'Лампа 2.json');
  write({ 1: {} }, '---.json');
  const files = read([{ ...project, name: 'Лодка 2', slug: '2' }, { ...project, name: '!!!', slug: 'project' }]);
  for (const file of files) assert.match(file.why, /no project/);
  assert.equal(read([project], ['---=lamp-shop']).find(f => f.name === '---.json').project, project);
});

test('exact card IDs take priority over earlier case variants and ambiguous IDs stay out', t => {
  const { write, read, project } = folder(t);
  project.board.read = () => ({ cards: ['A', 'Ab', 'AB'].map(id => ({ id, state: 'done' })) });
  write({ a: { text: 'First' }, A: { text: 'Exact' }, ab: {} });
  const [file] = read();
  assert.match(file.pieces.find(p => p.id === 'ab').why, /ambiguous/);
  assert.equal(file.pieces.find(p => p.state === 'new').entry.text, 'Exact');
  assert.match(file.pieces.find(p => p.id === 'a').why, /twice/);
});

test('matches projects and cards once, accounting for every id even on failure', t => {
  const { read, project, write, root } = folder(t);
  write({ a: {}, A: {}, 3: { text: 'Soon', links: [{ href: 'https://example.test' }] },
    7: {}, ['__proto__']: {}, bad: {}, 1: { text: 7 }, 2: { pics: {} } });
  const [file] = read();
  assert.equal(file.pieces.length, 8);
  assert.equal(file.pieces.filter(p => p.state === 'new').length, 2);
  assert.equal(file.pieces.find(p => p.id === '3').unfinished, true);
  assert.equal(file.pieces.find(p => p.id === '3').missingLinks, 1);
  assert.match(file.pieces.find(p => p.id === 'a' && p.state === 'out').why, /twice/);
  assert.match(file.pieces.find(p => p.id === '__proto__').why, /no such card/);
  assert.match(read([])[0].why, /no project/);
  const twin = { ...project, key: 'two', slug: 'second' };
  assert.match(read([project, twin])[0].why, /more than one/);
  assert.equal(read([project, twin], ['lamps=second'])[0].project.key, 'two');
  assert.throws(() => read([project], ['missing=lamp-shop']), /--as/);
  assert.throws(() => read([project], ['lamps=missing']), /--as/);
  const broken = read([{ ...project, board: { read() { throw Error('board offline'); } } }])[0];
  assert.equal(broken.pieces.length, 8);
  assert.ok(broken.pieces.every(p => p.state === 'out' && /offline/.test(p.why)));
  write({ 1: {} }, 'LampShop.json');
  assert.ok(read().every(f => /two files/.test(f.why)));
  fs.writeFileSync(path.join(root, 'bad.json'), '{');
  write({ cards: [] }, 'board.json');
  write([], 'list.json');
  const files = read();
  assert.match(files.find(f => f.name === 'bad.json').why, /valid JSON/);
  assert.match(files.find(f => f.name === 'board.json').why, /agenttales add/);
  assert.match(files.find(f => f.name === 'list.json').why, /object/);
});

function example(t) {
  const f = folder(t), { db } = kangentic(f.d);
  t.after(() => db.close());
  const photo = path.join(f.dir, 'new.png');
  fs.writeFileSync(photo, PNG(600, 400));
  const run = (...args) => cli(['import', f.root, '--as', 'lamps=lamp-shop', ...args]);
  const say = (id, text) => cli(['shipped', id, '--project', 'lamp-shop', '--say', text]);
  return { ...f, photo, run, say, store: () => load('kangentic:p1') };
}

function snapshot(root = process.env.AGENTTALES_HOME) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { recursive: true }).sort().map(name => {
    const file = path.join(root, name), s = fs.statSync(file);
    return [name, s.mtimeMs, s.isFile() && fs.readFileSync(file)];
  });
}

test('preview changes nothing, then --yes brings the words and pictures to the page', async t => {
  const f = example(t);
  f.write({ 1: { text: '  New   light.\nBlue.\x1b', pics: [{ file: 'new.png', title: 'Lamp', say: 'At night' }] },
    2: {}, 3: { text: 'Soon' }, 7: {}, 8: {} });
  const before = snapshot();
  const preview = f.run();
  assert.equal(preview.code, 0, preview.out);
  for (const pattern of [/5 pieces in 1 file/, /To bring in: 3, with 1 file/, /1 unfinished/, /7, 8: the board has no such card/, /--yes/]) {
    assert.match(preview.out, pattern);
  }
  assert.deepEqual(snapshot(), before);
  assert.equal(f.run('--yes').code, 0);
  const { Watch } = await import('../src/watch.js'), { serve } = await import('../src/server.js');
  const watch = new Watch();
  await watch.find();
  watch.read(watch.state.get('lamp-shop'));
  const server = await serve(watch, { port: 0, readOnly: true });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const page = await (await fetch(base + '/api/projects/lamp-shop')).json();
  const item = page.shipped.find(c => c.id === '1'), [m] = item.media;
  assert.equal(item.text, 'New light.\nBlue.');
  assert.deepEqual([m.title, m.w, m.h], ['Lamp — At night', 600, 400]);
  assert.deepEqual(Buffer.from(await (await fetch(base + m.src)).arrayBuffer()), PNG(600, 400));
  assert.ok(!page.shipped.some(c => c.id === '3'));
});

test('second import leaves even timestamps alone, edits update one piece and missing copies return', t => {
  const f = example(t);
  const update = title => f.write({ 1: { pics: [{ file: 'new.png', title }] }, 2: { text: 'Hello' } });
  update('One');
  assert.equal(f.run('--yes').code, 0);
  const first = snapshot(), other = f.store()[2];
  assert.match(f.run('--yes').out, /Already there: 2/);
  assert.deepEqual(snapshot(), first);
  update('Two');
  assert.match(f.run('--yes').out, /Already there: 1/);
  assert.deepEqual(f.store()[2], other);
  const [m] = f.store()[1].media;
  assert.equal(m.title, 'Two');
  const file = path.join(process.env.AGENTTALES_HOME, 'shipped/kangentic-p1', m.file);
  fs.unlinkSync(file);
  assert.equal(f.run('--yes').code, 0);
  assert.deepEqual(fs.readFileSync(file), PNG(600, 400));
});

test('saved explicitly before, during or after an import always wins', t => {
  const f = example(t);
  f.write({ 1: { text: 'Old' }, 2: { text: 'Older' } });
  assert.equal(f.say('1', 'Before').code, 0);
  assert.match(f.run('--yes').out, /Kept.*shipped.*1/);
  assert.equal(f.store()[2].text, 'Older');
  assert.equal(f.say('2', 'After').code, 0);
  assert.match(f.run('--yes').out, /Kept.*shipped.*2/);
  assert.equal(f.store()[1].text, 'Before');
  assert.equal(f.store()[2].text, 'After');
  const planned = importer.plan(f.root, [f.project]);
  save('lamp', '1', { at: 'today', text: 'During' });
  importer.apply(planned);
  assert.equal(load('lamp')[1].text, 'During');
});

test('automatic entries yield to choices, even an empty choice, but auto sources stay out', async t => {
  const f = folder(t);
  f.write({ 1: {}, 2: pics('x.png'), 3: { auto: true, text: 'Machine' } });
  fs.writeFileSync(path.join(f.dir, 'x.png'), PNG(300, 400));
  save('lamp', '2', { text: 'Preserve', media: [], auto: true });
  const plan = importer.plan(f.root, [f.project]);
  assert.match(plan.files[0].pieces[2].why, /not chosen by hand/);
  importer.apply(plan);
  await collect(f.project, [{ id: '1', state: 'done', evidence: { files: [{ file: f.outside }] } }]);
  const store = load('lamp');
  assert.equal(store[2].text, 'Preserve');
  assert.equal(store[2].auto, false);
  assert.ok(store[1].import);
  assert.deepEqual(store[1].media, []);
  assert.ok(!store[3]);
});

test('partial imports name every bad file and never turn failed pictures into empty choices', t => {
  const f = example(t);
  f.write({ 1: { pics: [{ file: 'new.png' }, {}, { file: 'new.png' }] },
    2: pics('missing.png'), 3: { ...pics('missing.png'), text: 'Survives' } });
  const r = f.run('--yes');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /missing file name/);
  assert.match(r.out, /2, missing.png/);
  assert.equal(f.store()[1].media.length, 2);
  assert.ok(!f.store()[2]);
  assert.equal(f.store()[3].text, 'Survives');
});

test('an unreadable source picture cannot erase a previous import with words', t => {
  const f = example(t);
  f.write({ 1: { text: 'First', ...pics('new.png') } });
  assert.equal(f.run('--yes').code, 0);
  const before = snapshot();
  fs.unlinkSync(f.photo);
  const result = f.run('--yes');
  assert.equal(result.code, 0);
  assert.match(result.out, /1: kept the previous import/);
  assert.match(result.out, /1, new.png/);
  assert.deepEqual(snapshot(), before);
  f.write({ 1: { text: 'Second', pics: [] } });
  assert.equal(f.run('--yes').code, 0);
  assert.deepEqual(f.store()[1].media, []);
});

test('separate write failures each have a line in the report', t => {
  const f = example(t);
  f.write({ 1: { text: 'One' }, 2: { text: 'Two' } });
  fs.mkdirSync(process.env.AGENTTALES_HOME);
  fs.writeFileSync(path.join(process.env.AGENTTALES_HOME, 'shipped'), 'blocks the directory');
  const result = f.run('--yes');
  assert.equal(result.code, 1);
  assert.match(result.out, /^lamps\.json, card 1: .+\nlamps\.json, card 2: /m);
});

test('terminal output names unmatched pieces and bad inputs safely', t => {
  const f = example(t);
  assert.equal(cli(['import']).code, 1);
  assert.equal(cli(['import', f.root]).code, 1);
  f.write({ ['9\x1b[2J']: {}, 2: { text: 'Hidden' } });
  // Win32 forbids ESC in filenames. CSI is legal and also a terminal control.
  f.write({ 8: {} }, process.platform === 'win32' ? 'strange\x9b.json' : 'strange\x1b.json');
  const r = cli(['import', f.root]);
  assert.equal(r.code, 0);
  assert.match(r.out, /3 pieces in 2 files/);
  assert.match(r.out, /--as lamps=/);
  assert.match(r.out, /9.*2J/);
  assert.doesNotMatch(r.out, /[\x1b\x9b]|Hidden/);
  assert.equal(f.run('--as', 'other=nosuch', '--yes').code, 1);
  assert.deepEqual(snapshot(), []);
});

test('a picture changed between preview and apply cannot replace a saved piece', t => {
  const f = folder(t), file = path.join(f.dir, 'new.png');
  fs.writeFileSync(file, PNG(400, 400));
  f.write({ 1: pics('new.png') });
  const plan = importer.plan(f.root, [f.project]);
  fs.writeFileSync(file, PNG(500, 400));
  assert.throws(() => importer.apply(plan), /1.*changed/);
  assert.deepEqual(load('lamp'), {});
});

test('the example in the import guide works with the demo board', async t => {
  const { demoFolders } = await import('../src/commands/demo.js');
  const { saveConfig } = await import('../src/config.js');
  const d = room(t), root = path.join(d, 'shipped');
  saveConfig({ folders: demoFolders(d) });
  const guide = fs.readFileSync(path.join(import.meta.dirname, '../docs/import.md'), 'utf8');
  const example = guide.split('```json')[1].split('```')[0];
  fs.mkdirSync(path.join(root, 'ridgeline'), { recursive: true });
  fs.writeFileSync(path.join(root, 'ridgeline.json'), example);
  fs.copyFileSync(path.join(import.meta.dirname, '../examples/ridgeline/pictures/maps-with-no-signal.png'), path.join(root, 'ridgeline/maps-with-no-signal.png'));
  const result = cli(['import', root, '--yes']);
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /To bring in: 2, with 1 file/);
  assert.match(result.out, /1 file \([1-9]\d* kB\)/);
  assert.match(result.out, /3: not chosen by hand/);
  assert.match(cli(['import', root]).out, /Already there: 2/);
});

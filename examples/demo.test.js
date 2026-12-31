import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { sounds, sameSound } from '../site/_tools/showcase/draw/sound.mjs';
import { setUp } from '../src/demo.js';

const drawing = path.resolve(import.meta.dirname, '../site/_tools/showcase/draw');
const manifest = () => JSON.parse(fs.readFileSync(path.join(drawing, 'drawn.json')));
const location = name => path.join(root, name);
const root = import.meta.dirname;
const projects = fs.readdirSync(root).filter(name => fs.existsSync(path.join(root, name, 'agenttales.json')));
const read = folder => fs.readFileSync(path.join(folder, 'agenttales.json'), 'utf8');

const guide = name => fs.readFileSync(path.join(root, '..', name), 'utf8');

test('demo help and guides describe all three projects', () => {
  const help = execFileSync(process.execPath, [path.join(root, '../bin/agenttales.js'), '--help'], { encoding: 'utf8' });
  const lines = [
    help.split('\n').find(line => line.includes('agenttales demo')),
    guide('README.md').split('\n').find(line => line.startsWith('`demo`')),
    guide('README.md').split('\n').find(line => line.startsWith('| `agenttales demo`')),
    guide('CONTRIBUTING.md').split('\n').find(line => line.includes('npm run demo')),
  ];
  assert.deepEqual(lines.filter(line => !/three made-up projects/i.test(line)), []);
});

test('the listening question points people to the trail sounds in the demo', () => {
  const row = guide('docs/open.md').split('\n').find(line => line.startsWith('| S7 |') && line.includes('Sounds for the trail'));
  assert.match(row || '', /\?\s*\|.*agenttales demo.*Ridgeline.*Sounds for the trail/);
});

test('setUp copies every project and dates each card and question', t => {
  const into = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-test-'));
  t.after(() => fs.rmSync(into, { recursive: true }));
  const originals = projects.map(name => read(path.join(root, name)));
  const now = Date.UTC(2030, 7, 30);
  const copies = setUp(into, now);
  assert.deepEqual(copies, projects.map(name => path.join(into, name)));
  copies.forEach((folder, i) => {
    assert.equal(read(path.join(root, projects[i])), originals[i]);
    const source = JSON.parse(originals[i]);
    for (const card of source.cards) {
      for (const item of [card, card.waiting].filter(Boolean)) {
        for (const key of ['startedAt', 'finishedAt', 'since']) {
          if (key in item) {
            assert.ok(item[key] >= 0);
            item[key] = new Date(now - item[key] * 864e5).toISOString();
          }
        }
      }
    }
    assert.deepEqual(JSON.parse(read(folder)), source);
  });
});

test('the demo fits in 5 MB and refers only to its own files and example links', () => {
  const generated = new Set(Object.keys(manifest().files));
  const used = new Set();
  for (const name of projects) {
    const folder = path.join(root, name), data = read(folder);
    for (const [url] of data.matchAll(/[a-z]+:\/\/[^"\s]+/gi)) assert.ok(url.startsWith('https://example.com/'), url);
    const { cards, steps } = JSON.parse(data), files = new Set();
    assert.equal(new Set(cards.map(c => c.id)).size, cards.length);
    for (const card of cards) {
      for (const link of [...(card.links || []), ...(card.waiting?.links || [])]) {
        assert.ok(link.url.startsWith('https://example.com/'), link.url);
      }
      if (card.state === 'doing') assert.ok(steps.includes(card.step));
      for (const { file, title } of card.pictures || []) {
        assert.ok(title.trim());
        assert.ok(fs.existsSync(path.join(folder, file)), file);
        files.add(file);
        used.add(name + '/' + file);
      }
    }
    assert.deepEqual(files, new Set(fs.readdirSync(path.join(folder, 'pictures')).map(f => 'pictures/' + f)));
  }
  assert.deepEqual(used, generated);
  const bytes = fs.readdirSync(root, { recursive: true }).reduce((total, file) => total + fs.statSync(path.join(root, file)).size, 0);
  assert.ok(bytes < 5e6, bytes + ' bytes');
});

test('every picture, sound and film matches the recorded drawing', () => {
  for (const [name, digest] of Object.entries(manifest().files)) {
    assert.equal(createHash('sha256').update(fs.readFileSync(location(name))).digest('hex'), digest, name);
  }
});

test('trail sounds match the samples and fade to silence without clipping', () => {
  for (const [name, generate] of Object.entries(sounds)) {
    const wav = fs.readFileSync(location(name));
    assert.ok(sameSound(wav, generate()), name);
    assert.equal(wav.length, 44 + 2 * 22050 * 2);
    assert.equal(wav.readInt16LE(44), 0);
    assert.equal(wav.readInt16LE(wav.length - 2), 0);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.ok(peak > 20000 && peak < 26000);
  }
});

test('redraw every picture and film with the original tools', t => {
  const result = execFileSync(process.execPath, [path.join(drawing, 'draw.mjs'), '--check'], { encoding:'utf8' });
  if (result.trim()) t.diagnostic(result.trim());
});

test('the demo command serves all three projects, their work and every result', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-command-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const command = path.join(root, '../bin/agenttales.js');
  const child = spawn(process.execPath, [command, 'demo', '--no-open'], {
    env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp },
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 35000,
  });
  const closed = once(child, 'close');
  try {
    let output = '';
    for await (const chunk of child.stdout) {
      output += chunk;
      if (output.includes('Press Ctrl+C')) break;
    }
    const port = /localhost:(\d+)/.exec(output)?.[1];
    assert.ok(port, 'demo did not print an address');
    const signal = AbortSignal.timeout(30000);
    const get = route => fetch('http://127.0.0.1:' + port + route, { signal });
    const { projects: list, problems } = await (await get('/api/projects')).json();
    assert.deepEqual(problems, []);
    const slugs = list.map(p => p.slug).sort();
    assert.deepEqual(slugs, ['ridgeline', 'stockwell', 'switchover']);
    const expected = Object.keys(manifest().files).length;
    let pages, shipped, media;
    do {
      pages = await Promise.all(slugs.map(async slug => (await get('/api/projects/' + slug)).json()));
      shipped = pages.flatMap(p => p.shipped);
      media = shipped.flatMap(piece => piece.media);
      if (media.length >= expected) break;
      await delay(100, null, { signal });
    } while (!signal.aborted);
    assert.equal(media.length, expected);
    assert.deepEqual(new Set(media.map(m => m.kind)), new Set(['audio', 'image', 'video']));
    assert.ok(shipped.some(piece => piece.text && !piece.media.length));
    const cards = pages.flatMap(p => p.cards);
    for (const { waiting } of cards) {
      if (waiting?.since != null) assert.match(String(waiting.since), /^\d{4}-\d\d-\d\dT/);
    }
    const [ridge, shop, payments] = pages;
    const card = (page, id) => page.cards.find(c => c.id === String(id));
    const result = (page, id) => page.shipped.find(c => c.id === String(id));
    assert.equal(result(ridge, 7).media[0].kind, 'image');
    assert.equal(result(ridge, 6).media[0].kind, 'video');
    assert.deepEqual(result(ridge, 15).media.map(m => m.kind), ['audio', 'audio']);
    assert.equal(card(ridge, 15).links[0].url, 'https://example.com/ridgeline/pull/27');
    assert.ok(result(payments, 2).text && !result(payments, 2).media.length);
    const question = card(ridge, 11).waiting, sign = card(shop, 13).waiting;
    assert.deepEqual(question.choices.map(c => c.recommended), [true, false, false]);
    assert.ok(sign.act && sign.since && !sign.choices.length);
    assert.equal(sign.links[0].url, 'https://example.com/stockwell/pull/48');
    const stopped = card(payments, 13);
    assert.ok(stopped.state === 'doing' && !stopped.working && !stopped.waiting);
    assert.ok(card(ridge, 4).state === 'doing' && card(ridge, 4).working);
    assert.equal(card(shop, 4).state, 'todo');
    assert.equal(card(payments, 12).state, 'planned');
    assert.deepEqual(['waiting', 'working', 'done'].map(k => list.reduce((n,p) => n+p[k], 0)), [2, 6, 20]);
    for (const { src, kind, full } of media) {
      const response = await get(src);
      assert.equal(response.status, 200);
      if (full) {
        const original = await get(full);
        assert.equal(original.status, 200);
        assert.equal(original.headers.get('content-type'), 'image/png');
        assert.ok((await original.arrayBuffer()).byteLength);
      }
      const types = { image: full ? 'image/jpeg' : 'image/png', video: 'video/mp4', audio: 'audio/wav' };
      assert.equal(response.headers.get('content-type'), types[kind]);
      assert.ok((await response.arrayBuffer()).byteLength);
    }
  } finally {
    child.kill();
    await closed;
    if (process.platform !== 'win32') assert.deepEqual(fs.readdirSync(temp), []);
  }
});

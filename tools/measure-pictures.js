/** node tools/measure-pictures.js HOME-WITH-IMPORTS [--from PROGRAM] [--details FILE]
 * Keep details private. They identify individual cards. Only run trusted local copies.
 */
import { fork } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chrome } from './look.js';
import { findProjects } from '../src/boards/index.js';
import { loadConfig } from '../src/config.js';
import { load, delivered, fileFor, listed } from '../src/shipped.js';

function distance(a, b) {
  if (!a || !b || a.kind !== b.kind) return Infinity;
  if (a.kind !== 'image') return Math.abs(a.sec - b.sec) < .12 ? Math.abs(a.sec - b.sec) : Infinity;
  if (Math.abs(a.ratio / b.ratio - 1) > .03) return Infinity;
  let edges = 0, colour = 0;
  for (let i = 0; i < a.edges.length; i++) edges += a.edges[i] !== b.edges[i];
  for (let i = 0; i < a.rgb.length; i++) colour += Math.abs(a.rgb[i] - b.rgb[i]);
  return edges / 2 + 2 * colour / a.rgb.length;
}

export function judge(picks, pieces, limit) {
  const pairs = [];
  picks.forEach((a, i) => pieces.forEach((b, j) => {
    const d = distance(a, b);
    if (d < limit) pairs.push({ i, j, d });
  }));
  const used = new Set(), found = new Set();
  for (const { i, j } of pairs.sort((a, b) => a.d - b.d)) {
    if (used.has(i) || found.has(j)) continue;
    used.add(i);
    found.add(j);
  }
  return { right: found.size, wrong: picks.length - found.size, missed: pieces.length - found.size };
}

// Runs in Chrome. Drawing directly to the tiny grids would skip too many pixels.
async function fingerprint([url, kind]) {
  if (kind !== 'image') {
    const media = document.createElement(kind);
    media.muted = true;
    media.preload = 'metadata';
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(reject, 8000);
        media.onloadedmetadata = () => { clearTimeout(timer); resolve(); };
        media.onerror = () => { clearTimeout(timer); reject(); };
        media.src = url;
      });
      return { kind, sec: media.duration };
    } finally { media.removeAttribute('src'); media.load(); }
  }
  const bmp = await createImageBitmap(await (await fetch(url)).blob());
  const ctx = new OffscreenCanvas(544, 512).getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 544, 512);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, 544, 512);
  const ratio = bmp.width / bmp.height;
  bmp.close();
  const pixels = ctx.getImageData(0, 0, 544, 512).data;
  function grid(w, h) {
    const sums = new Float64Array(w * h * 3), dx = 544 / w, dy = 512 / h;
    for (let y = 0; y < 512; y++) for (let x = 0; x < 544; x++) {
      const to = (Math.floor(y / dy) * w + Math.floor(x / dx)) * 3;
      for (let c = 0; c < 3; c++) sums[to + c] += pixels[(y * 544 + x) * 4 + c];
    }
    return Array.from(sums, v => Math.round(v / dx / dy));
  }
  const a = grid(17, 16), grey = i => .299 * a[i] + .587 * a[i + 1] + .114 * a[i + 2];
  const edges = [];
  for (let i = 0; i < a.length; i += 3) if (i % 51 !== 48) edges.push(grey(i) > grey(i + 3));
  return { kind, ratio, edges, rgb: grid(32, 32) };
}

export async function fingerprints(browser, files) {
  const server = http.createServer((req, res) => {
    if (req.headers.host !== '127.0.0.1:' + server.address().port) return res.writeHead(403).end();
    if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Measure</title>');
    const file = /^\/\d+$/.test(req.url) && files[+req.url.slice(1)];
    if (!file) return res.writeHead(404).end();
    res.setHeader('Content-Type', file.type);
    fs.createReadStream(file.full).on('error', () => res.destroy()).pipe(res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let tab;
  try {
    tab = await browser.open('http://127.0.0.1:' + server.address().port + '/');
    await tab.until("location.protocol === 'http:'");
    const results = [];
    for (let i = 0; i < files.length; i += 12) {
      const batch = files.slice(i, i + 12).map((f, j) => f && ['/' + (i + j), f.type.split('/')[0]]);
      results.push(...await tab.eval(`Promise.all(${JSON.stringify(batch)}.map(f => f && (${fingerprint})(f).catch(() => null)))`));
    }
    return results;
  } finally {
    server.closeAllConnections();
    server.close();
    await tab?.close();
  }
}

const here = fileURLToPath(import.meta.url);

// An older collector can ask Git to smudge a pointer. Supply a local reader
// instead of invoking an installed LFS client that could download an object.
export function localLfs(dir, bytes) {
  const pointer = /^version https:\/\/git-lfs[^\n]*\noid sha256:([a-f0-9]{64})\r?\nsize (\d+)/.exec(bytes.toString('latin1', 0, 1024));
  if (!pointer) return bytes;
  const [, id, length] = pointer;
  const file = path.join(dir, '.git/lfs/objects', id.slice(0, 2), id.slice(2, 4), id);
  try {
    const s = fs.lstatSync(file);
    if (s.isFile() && s.size === Number(length) && s.size <= 100e6) return fs.readFileSync(file);
  } catch { /* a missing object stays a pointer and is skipped */ }
  return bytes;
}

function environment(dir) {
  return {
    ...process.env, AGENTTALES_HOME: dir, GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'filter.lfs.smudge', GIT_CONFIG_VALUE_0: '"$MEASURE_NODE" "$MEASURE_SCRIPT" --local-lfs',
    MEASURE_NODE: process.execPath, MEASURE_SCRIPT: here
  };
}

function sources(media, locate) {
  return media.map(m => {
    const [, , project, file] = (m.full || m.src).split('/');
    return locate(decodeURIComponent(project), file);
  });
}

// Run the other version in its own home, using exactly the cards we read.
async function collect(from, boards) {
  const api = await import(pathToFileURL(path.resolve(from, 'src/shipped.js')));
  const start = performance.now(), results = [];
  for (const { project, cards } of boards) {
    await api.collect(project, cards);
    results.push(api.delivered(project, cards).map(c => ({ id: c.id, files: sources(c.media, api.fileFor) })));
  }
  process.send({ results, seconds: (performance.now() - start) / 1000 });
}

async function measure() {
  const { values: { from = '.', details }, positionals: [home] } = parseArgs({
    allowPositionals: true, options: { from: { type: 'string' }, details: { type: 'string' } }
  });
  if (!home) throw new Error('Give the home with the imported choices.');
  process.env.AGENTTALES_HOME = path.resolve(home);
  const { projects, problems } = await findProjects(loadConfig());
  if (problems.length) throw new Error('Some boards could not be read.');
  const boards = projects.map(p => ({
    project: { key: p.key, path: p.path }, cards: p.board.read(p).cards.filter(c => c.state === 'done')
  }));
  const scratch = path.resolve('build/scratch');
  fs.mkdirSync(scratch, { recursive: true });
  const dir = fs.mkdtempSync(path.join(scratch, 'measure-'));
  try {
    fs.copyFileSync(path.join(home, 'config.json'), path.join(dir, 'config.json'));
    const child = fork(here, ['--collect', from], { env: environment(dir) });
    let data;
    child.once('message', value => { data = value; });
    child.send(boards);
    const [code] = await once(child, 'exit');
    if (code !== 0 || !data) throw new Error('Collection failed.');
    const bytes = fs.readdirSync(dir, { recursive: true }).reduce((n, f) => {
      const s = fs.statSync(path.join(dir, f));
      return n + (s.isFile() ? s.size : 0);
    }, 0);
    const files = [], rows = [], add = list => list.map(f => files.push(f) - 1);
    let done = 0, visible = 0;
    boards.forEach(({ project, cards }, i) => {
      const saved = load(project.key), picks = new Map(data.results[i].map(x => [x.id, x.files]));
      done += cards.length;
      visible += data.results[i].filter(x => x.files.length).length;
      // A board that supplies its own gallery also chooses which cards stay empty.
      const attachments = cards.flatMap(c => c.evidence?.files || []);
      if (attachments.length && attachments.every(listed) && !cards.some(c => c.evidence?.commits)) return;
      for (const card of cards) {
        if (!saved[card.id]?.import || card.evidence?.files?.some(listed)) continue;
        const [entry] = delivered(project, [card]);
        rows.push({ project: i + 1, id: card.id, picks: add(picks.get(card.id)), pieces: add(sources(entry.media, fileFor)) });
      }
    });
    if (!rows.length) throw new Error('No imported choices to compare.');
    console.log({ done, visible, judged: rows.length, empty: rows.filter(r => !r.pieces.length).length,
      seconds: +data.seconds.toFixed(2), MB: +(bytes / 1e6).toFixed(2), load: os.loadavg()[0] });
    const browser = await chrome();
    let looks;
    try { looks = await fingerprints(browser, files); } finally { await browser.close(); }
    console.log('Unread pieces or picks:', looks.filter(x => !x).length);
    function totals(group, limit) {
      const sum = { right: 0, wrong: 0, missed: 0, wrongOnEmpty: 0 };
      for (const r of group) {
        const result = judge(r.picks.map(i => looks[i]), r.pieces.map(i => looks[i]), limit);
        for (const k of Object.keys(result)) sum[k] += result[k];
        if (!r.pieces.length) sum.wrongOnEmpty += result.wrong;
        if (limit === 8) r.result = result;
      }
      return sum;
    }
    console.table([6, 8, 10, 12].map(limit => ({ limit, ...totals(rows, limit) })));
    console.table(boards.map((_, i) => ({ project: i + 1, ...totals(rows.filter(r => r.project === i + 1), 8) })));
    if (details) fs.writeFileSync(details, JSON.stringify(rows, null, 2), { mode: 0o600 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

if (process.argv[1] === here) {
  if (process.argv[2] === '--local-lfs') process.stdout.write(localLfs(process.cwd(), fs.readFileSync(0)));
  else if (process.argv[2] === '--collect') process.once('message', boards => collect(process.argv[3], boards));
  else await measure();
}

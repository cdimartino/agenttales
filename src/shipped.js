/**
 * What each finished piece of work delivered: words, pictures, film. Keep small copies where possible. Three sources, best first:
 *   1. what an agent or a person saved with `agenttales shipped`
 *   2. files attached to the card: what-was-shipped.md, and pictures
 *   3. pictures the card's own commits added, and the board's own summary
 */
import { printable } from './words.js';
import { guarded } from './git.js';
import { picture, copies } from './small.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { home, readJson, writeJson } from './config.js';
import { execFile } from 'node:child_process';

export const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.flac': 'audio/flac', '.wav': 'audio/wav' };
const MAX = 100e6, GIT_COPY_LIMIT = 2e6, MOST = 6, DAY = 864e5;
/** Not a result: earlier states, tests of the test, mock-ups, and the pieces a picture is made from. */
const NOT_RESULT = /before|\bold\b|baseline|diagnostic|reject|fail|mock|reference|pasted|probe|mask|icon|stale|(^|\/)(assets|addons|tools|node_modules|vendor|public|static|source|sources)\//i;
const WORDS = /what-was-shipped.*\.md$/i;
const safe = s => String(s).replace(/[^\w.-]+/g, '-').replace(/^\.+/, '');

const root = () => path.join(home(), 'shipped');
const folder = key => path.join(root(), safe(key));
const index = key => path.join(folder(key), 'shipped.json');
export const load = key => readJson(index(key), {});
// The CLI and importer both save synchronously. Hold the lock only for the
// index update, never while searching Git or making a picture.
function lock(file) {
  const until = Date.now() + 5000, wait = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    try {
      const fd = fs.openSync(file, 'wx', 0o600);
      return () => { fs.closeSync(fd); fs.rmSync(file, { force: true }); };
    } catch (e) {
      if (e.code !== 'EEXIST' && !(process.platform === 'win32' && e.code === 'EPERM')) throw e;
      try {
        if (Date.now() - fs.lstatSync(file).mtimeMs > 10000) fs.unlinkSync(file);
      } catch (error) {
        if (!['ENOENT', 'EPERM'].includes(error.code)) throw error;
      }
      if (Date.now() >= until) throw new Error('Another program is saving finished work. Wait a moment and try again.');
      Atomics.wait(wait, 0, 0, 15);
    }
  }
}

function discard(key, previous, entries) {
  const inUse = new Set();
  for (const e of Object.values(entries)) for (const m of e.media || []) {
    for (const name of [m.file, m.small, m.full]) inUse.add(name);
  }
  for (const m of previous.media) {
    // Only remove a copy made by the previous collector. Never follow a path
    // from the index, or sweep other files in the directory.
    if (inUse.has(m.file) || !/^[\w.-]*-[a-f0-9]{12}\.\w+$/.test(m.file) || !kind(m.file)) continue;
    const file = path.join(folder(key), m.file);
    if (plain(file)) fs.unlinkSync(file);
  }
}

export function save(key, card, entry, check) {
  fs.mkdirSync(folder(key), { recursive: true, mode: 0o700 });
  const release = lock(index(key) + '.lock');
  try {
    const entries = load(key), previous = Object.hasOwn(entries, card) ? entries[card] : undefined;
    if (check && !check(previous)) return false;
    const next = { ...entries, [card]: entry };
    writeJson(index(key), next);
    if (check && previous?.media?.length) discard(key, previous, next);
    return true;
  } finally { release(); }
}

/** Reads a picture's size from its first bytes, so tiny ones can be skipped and the page doesn't jump. */
export function size(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 10 && b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length > 30 && b.toString('latin1', 8, 12) === 'WEBP') {
    const k = b.toString('latin1', 12, 16);
    if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (k === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  }
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += m === 0xff ? 1 : 2 + (m >= 0xd0 && m <= 0xd9 ? 0 : b.readUInt16BE(i + 2));
  }
  return null;
}

/** "task-30-web-map-844x390.png" reads as "Web map". */
export function titleFrom(name) {
  const s = path.basename(name, path.extname(name)).replace(/^[0-9a-f-]{36}_/, '').replace(/_/g, '-').replace(/\btask-?\d+-?|\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b|\d{3,4}x\d{3,4}|screenshot|\d{4}-\d\d-\d\dT[\dZ.-]+/gi, ' ').replace(/[\s-]+/g, ' ').trim().replace(/^\d+ /, '');
  return s.length > 2 ? s[0].toUpperCase() + s.slice(1) : '';
}

/** Copies one picture, film or sound in. Returns how the page should show it, or null if it isn't one. */
export function keep(key, card, name, bytes, title) {
  const ext = path.extname(name).toLowerCase(), type = TYPES[ext];
  if (!type || !bytes?.length || bytes.length > MAX) return null;
  const s = type.startsWith('image/') ? size(bytes) : null;
  if (s && s[0] * s[1] > 100e6) return null;
  const file = `${safe(card)}-${crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12)}${ext}`;
  fs.mkdirSync(folder(key), { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(folder(key), file), bytes, { mode: 0o600 });
  return { file, kind: type.split('/')[0], title: title ?? titleFrom(name), ...(s ? { w: s[0], h: s[1] } : {}) };
}

const useful = m => m && !(m.w && (Math.min(m.w, m.h) < 200 || Math.max(m.w, m.h) / Math.min(m.w, m.h) > 6));
export const tidy = md => md.replace(/^#+ .*$/gm, '').replace(/^[^\S\n]*(?:[-*]|\d+\.) /gm, '\n').replace(/[*`]/g, '').split(/\n[^\S\n]*(?:\n[^\S\n]*)+/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n').slice(0, 4000);

const kind = name => TYPES[path.extname(name).toLowerCase()]?.split('/')[0];
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function plain(file) {
  try {
    const s = fs.lstatSync(file);
    if (s.isFile() && s.size && s.size <= MAX) return { path: file, size: s.size, at: s.mtimeMs };
  } catch { /* a worktree can disappear */ }
  return null;
}

function read(from) {
  try {
    const now = plain(from.path);
    if (now?.size === from.size && now.at === from.at) return fs.readFileSync(from.path);
  } catch { /* the file is gone */ }
  return null;
}

// Raw objects only. No smudge filters, external diffs or on-demand fetches.
function local(dir, args, input) {
  return new Promise(resolve => {
    const child = execFile('git', ['--no-optional-locks', '-C', dir, ...args], {
      env: guarded(),
      timeout: 30000, maxBuffer: MAX + 1024, encoding: 'buffer', windowsHide: true
    }, (error, out) => resolve(error ? null : out));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

const ranges = new Map();
async function history(dir, { from, to }) {
  if (!dir || ![from, to].every(v => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(v))) return null;
  const range = from + '..' + to, key = dir + '\0' + range;
  if (ranges.has(key)) return ranges.get(key);
  const raw = await local(dir, ['log', '--no-show-signature', '--first-parent', '--no-merges', '--raw', '--no-abbrev',
    '--no-ext-diff', '--no-textconv', '-z', '--diff-filter=AM', '--format=%H %ct', range]);
  if (!raw) return null;
  const fields = raw.toString().split('\0'), commits = [], files = new Map();
  let commit, at;
  for (let i = 0; i < fields.length; i++) {
    const line = fields[i].trimStart();
    const header = /^([0-9a-f]+) (\d+)$/.exec(line);
    if (header) {
      commit = header[1];
      at = Number(header[2]) * 1000;
      commits.push(commit);
    } else if (line.startsWith(':')) {
      const name = fields[++i], match = /^:\d+ 100\d+ \S+ ([0-9a-f]+) [AM]$/.exec(line);
      if (match && kind(name) && !NOT_RESULT.test(name) && !files.has(name)) {
        files.set(name, { name, blob: match[1], commit, at });
      }
    }
  }
  // The log omits merges, deletions and renames. Only offer a regular file
  // whose path and contents survived to the card's final commit.
  const names = [...files.keys()], present = new Set();
  for (let i = 0; i < names.length; i += 100) {
    const tree = await local(dir, ['--literal-pathspecs', 'ls-tree', '-z', '--full-tree', to, '--', ...names.slice(i, i + 100)]);
    if (!tree) return null;
    for (const line of tree.toString().split('\0')) {
      const match = /^100\d+ blob ([0-9a-f]+)\t(.*)$/s.exec(line);
      if (match && files.get(match[2])?.blob === match[1]) present.add(match[2]);
    }
  }
  const result = { commits, files: [...files.values()].filter(f => present.has(f.name)) };
  ranges.set(key, result);
  return result;
}

// A board can list a picture without giving it a caption. Only an absent
// title leaves the choice to the collector.
export const listed = file => file.title != null;

// A stacked range can include work already finished on another card. Include
// saved cards here too, even though they won't be searched again.
async function sources(project, done) {
  const byCard = new Map(), sizes = new Map();
  for (const card of done) {
    const record = { files: [], text: '', missing: false };
    byCard.set(card, record);
    try {
      for (const f of card.evidence?.files || []) {
        const name = f.name || path.basename(f.file), from = plain(f.file);
        if (WORDS.test(name)) {
          if (from && from.size <= 1e6) record.text ||= tidy(String(read(from) || ''));
          continue;
        }
        if (!kind(name) || (!listed(f) && NOT_RESULT.test(name))) continue;
        if (listed(f)) record.chosen = true;
        if (!from) { record.missing = true; continue; }
        sizes.set(from.size, (sizes.get(from.size) || 0) + 1);
        record.files.push({ name, title: f.title, from, at: from.at, size: from.size });
      }
      if (card.evidence?.commits) {
        record.log = await history(project.path, card.evidence.commits);
        if (!record.log) record.missing = true;
      }
    } catch (e) { record.error = e; }
  }
  const length = c => byCard.get(c).log?.commits.length || 0;
  const earlier = [...done].sort((a,b) => (Date.parse(a.finishedAt) || 0) - (Date.parse(b.finishedAt) || 0)
    || length(a) - length(b));
  const claimed = new Map(), commits = new Set();
  for (const card of earlier) {
    const record = byCard.get(card);
    record.hadFiles = record.files.length > 0;
    record.files = record.files.filter(f => {
      if (sizes.get(f.size) === 1) return true;
      const bytes = read(f.from);
      if (!bytes) { record.missing = true; return false; }
      const hash = digest(bytes);
      if (!claimed.has(hash)) claimed.set(hash, card);
      return listed(f) || claimed.get(hash) === card;
    });
    if (record.log) {
      record.git = record.log.files.filter(f => !commits.has(f.commit));
      for (const hash of record.log.commits) commits.add(hash);
    }
  }
  return byCard;
}

const blob = (dir, id) => local(dir, ['cat-file', 'blob', id]);
async function committed(dir, record) {
  if (!record.git?.length) return [];
  const info = await local(dir, ['cat-file', '--batch-check'], record.git.map(f => f.blob).join('\n') + '\n');
  const lines = info?.toString().split('\n'), files = [];
  let common;
  for (const [i, file] of record.git.entries()) {
    const length = Number(lines?.[i]?.split(' ')[2]);
    if (!length || length > MAX) { record.missing = true; continue; }
    if (length <= 1024) {
      const data = (await blob(dir, file.blob))?.toString();
      if (!data) { record.missing = true; continue; }
      if (data.startsWith('version https://git-lfs')) {
        const pointer = /^oid sha256:([0-9a-f]{64})\r?\nsize (\d+)\r?$/m.exec(data);
        common ??= (await local(dir, ['rev-parse', '--path-format=absolute', '--git-common-dir']))?.toString().trim();
        if (!common || !pointer) { record.missing = true; continue; }
        const [, id, bytes] = pointer;
        const from = plain(path.join(common, 'lfs/objects', id.slice(0,2), id.slice(2,4), id));
        if (from?.size !== Number(bytes)) { record.missing = true; continue; }
        files.push({ ...file, from, size: from.size });
        continue;
      }
    }
    // Only a PNG can yield a smaller view when there is no file on disk.
    if (length <= GIT_COPY_LIMIT || /\.png$/i.test(file.name)) files.push({ ...file, size: length });
  }
  return files;
}

const bytesOf = (dir, f) => f.from ? read(f.from) : blob(dir, f.blob);

function subject(name) {
  const base = path.basename(name, path.extname(name)).toLowerCase()
    .replace(/^[0-9a-f-]{36}_/, '').replace(/[_\s.]+/g, '-')
    .replace(/\d{3,4}x\d{3,4}|\b\d{3,4}p?\b|\b(?=[0-9a-f]*\d)[0-9a-f]{6,40}\b|\b[vr]\d+\b|\b(final|new|verified|verify|verification|independent|review|screenshot|qa|clean|revised)\b|\btask-?\d+\b/g, ' ')
    .replace(/[\s-]+/g, ' ').trim();
  return kind(name) + ':' + (base || path.basename(path.dirname(name)));
}

function similar(a, b) {
  if (!a || !b || Math.abs(a.ratio / b.ratio - 1) > .03) return false;
  let edges = 0, colour = 0;
  for (let i = 0; i < a.edges.length; i++) edges += a.edges[i] !== b.edges[i];
  for (let i = 0; i < a.rgb.length; i++) colour += Math.abs(a.rgb[i] - b.rgb[i]);
  return edges / 2 + 2 * colour / a.rgb.length < 12;
}

/** Count hours back from the last candidate. A card can wait days to be archived. */
export function choose(files) {
  const last = files.reduce((latest, f) => Math.max(latest, f.at), -Infinity);
  const wide = files.some(f => f.w > f.h);
  const late = f => (last - f.at) / 36e5 + (wide && f.w < .9 * f.h ? 6 : 0) + (f.look?.spread < 15 ? 3 : 0);
  const picks = [], subjects = new Set();
  for (const f of [...files].sort((a,b) => late(a) - late(b))) {
    if (picks.length === MOST || late(f) > 6) break;
    const key = subject(f.name);
    if (subjects.has(key) || picks.some(p => similar(p.look, f.look))) continue;
    subjects.add(key);
    picks.push(f);
  }
  return picks;
}

async function dimensions(dir, f) {
  if (kind(f.name) !== 'image') return true;
  let bytes;
  if (f.from) {
    let fd;
    try {
      fd = fs.openSync(f.from.path, 'r');
      const header = Buffer.alloc(Math.min(65536, f.size));
      bytes = header.subarray(0, fs.readSync(fd, header));
    } catch { return false; }
    finally { if (fd !== undefined) fs.closeSync(fd); }
  } else bytes = await bytesOf(dir, f);
  if (!bytes) return false;
  [f.w, f.h] = size(bytes) || [];
  return true;
}

async function select(dir, record) {
  if (record.chosen) return record.files.filter(listed).slice(0, MOST);
  const files = [...record.files, ...await committed(dir, record)].sort((a,b) => b.at - a.at);
  const candidates = [];
  for (const f of files) {
    if (candidates.length && candidates[0].at - f.at > 6 * 36e5) break;
    if (!await dimensions(dir, f)) { record.missing = true; continue; }
    if (useful(f)) candidates.push(f);
  }
  // Only decode contenders. If one falls back, its replacement gets a turn too.
  for (;;) {
    const picks = choose(candidates);
    const next = picks.find(f => /\.png$/i.test(f.name) && f.look === undefined);
    if (!next) return picks;
    const bytes = await bytesOf(dir, next);
    const image = bytes && await picture(bytes);
    if (!image && !next.from && next.size > GIT_COPY_LIMIT) {
      candidates.splice(candidates.indexOf(next), 1);
      continue;
    }
    next.look = image?.look || null;
    next.pixels = image?.pixels;
    for (const f of candidates) if (!picks.includes(f)) delete f.pixels;
  }
}

// Manual saves and imports use keep directly. Only the collector trades large
// originals for smaller copies or references to files that are already here.
async function automatic(key, card, f, bytes, hash) {
  const ext = path.extname(f.name).toLowerCase(), title = f.title || titleFrom(f.name);
  const [w, h] = kind(f.name) === 'image' ? size(bytes) || [] : [];
  if (w * h > 100e6) return null;
  const original = `${safe(card)}-source-${hash.slice(0, 12)}${ext}`;
  const meta = { kind: kind(f.name), title, ...(w ? { w, h } : {}) };
  if (ext === '.png' && bytes.length > 60000) {
    const pixels = f.pixels || (await picture(bytes))?.pixels;
    const result = pixels && await copies(pixels, bytes.length);
    if (result) {
      const small = keep(key, card, 'small.jpg', Buffer.from(result.small), title).file;
      const file = result.view ? keep(key, card, 'view.jpg', Buffer.from(result.view), title).file
        : keep(key, card, f.name, bytes, title).file;
      return { ...meta, file, small, ...(result.view && f.from ? { full: original, from: f.from } : {}) };
    }
  }
  if (bytes.length > 500000 && f.from) return { ...meta, file: original, from: f.from };
  if (bytes.length > GIT_COPY_LIMIT) return null;
  return keep(key, card, f.name, bytes, title);
}

async function gather(project, card, record) {
  const media = [], seen = new Set();
  for (const f of await select(project.path, record)) {
    const bytes = await bytesOf(project.path, f);
    if (!bytes) { record.missing = true; continue; }
    const hash = digest(bytes);
    if (!listed(f) && seen.has(hash)) continue;
    seen.add(hash);
    const piece = await automatic(project.key, card.id, f, bytes, hash);
    if (piece) media.push(piece);
  }
  return { media, text: record.text, auto: !record.chosen && !!media.length };
}

const tried = new Map();
const refresh = e => e?.auto === true && e.media?.length && e.rules !== 2 && !e.at && !e.import;
const attempt = (project, c) => index(project.key) + '#' + c.id;

const finished = cards => cards.filter(c => c.state === 'done' && c.id);
const needs = (have, c) => !Object.hasOwn(have, c.id) || refresh(have[c.id]);

export function looking(project, cards, have = load(project.key)) {
  const done = finished(cards);
  const looked = done.filter(c => !needs(have, c) || tried.has(attempt(project, c))).length;
  return looked < done.length ? { looked, of: done.length } : null;
}

/** Fill empty cards and revisit older guesses once. Give late attachments a day to arrive. */
export async function collect(project, cards) {
  let have;
  try { have = load(project.key); }
  catch (e) { console.error(printable(e.message)); return 0; }
  const done = finished(cards);
  const todo = done.filter(c => needs(have, c) && Date.now() - (tried.get(attempt(project, c)) || 0) >= 6e5);
  if (!todo.length) return 0;
  const records = await sources(project, done);
  let n = 0;
  for (const c of todo.sort((a,b) => (Date.parse(b.finishedAt) || 0) - (Date.parse(a.finishedAt) || 0))) {
    try {
      const before = Object.hasOwn(have, c.id) ? have[c.id] : undefined;
      const record = records.get(c);
      if (record.error) throw record.error;
      const found = await gather(project, c, record);
      const old = Date.now() - Date.parse(c.finishedAt || 0) > DAY;
      if (!before && !found.media.length && !found.text && !old) continue;
      const gone = record.missing || (!record.hadFiles && !record.log?.files.length);
      const entry = before && gone ? before : { ...found, text: found.text || before?.text || '' };
      const unchanged = current => JSON.stringify(current) === JSON.stringify(before);
      if (save(project.key, c.id, { ...entry, rules: 2 }, unchanged)) n++;
    } catch (e) {
      console.error(printable(`Could not look for pictures for card ${c.id}. ${e.message}`));
    } finally {
      records.delete(c);
      tried.set(attempt(project, c), Date.now());
    }
  }
  return n;
}

function unchanged(from) {
  const current = plain(from.path);
  return current && current.at === from.at && current.size === from.size;
}

/** Name every public field. In particular, never send the source path. */
function onPage(prefix, m) {
  const available = !m.from || unchanged(m.from);
  if (!available && !m.full) return [];
  const { kind, title, w, h } = m;
  const item = { kind, title, w, h, src: prefix + m.file };
  if (m.small) item.small = prefix + m.small;
  if (m.full && available) item.full = prefix + m.full;
  return [item];
}

/** Every finished card, newest first, ready for the page. */
export function delivered(project, cards, have = load(project.key)) {
  const prefix = `/shipped/${encodeURIComponent(safe(project.key))}/`;
  return cards.filter(c => c.state === 'done').map(c => {
    const e = have[c.id] || {}, media = (e.media || []).flatMap(m => onPage(prefix, m));
    return { id: c.id, title: c.title, group: c.group, at: c.finishedAt, text: e.text || c.summary || '',
      media, links: c.links, auto: !!(e.auto && media.length) };
  }).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
}

/** The request carries a store name. Only the local index can supply an original's path. */
export function fileFor(p, f) {
  if (!/^[\w.-]+$/.test(p) || !/^[\w.-]+$/.test(f) || p.startsWith('.') || f.startsWith('.')) return null;
  const type = TYPES[path.extname(f).toLowerCase()], full = path.join(root(), p, f);
  if (!type) return null;
  const copy = plain(full);
  if (copy) return { full, type, size: copy.size, at: copy.at };
  for (const entry of Object.values(load(p))) {
    for (const m of entry.media || []) {
      if (m.from && (m.full || m.file) === f && unchanged(m.from)) return { full: m.from.path, type, size: m.from.size, at: m.from.at };
    }
  }
  return null;
}

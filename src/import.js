import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileFor, keep, load, save, TYPES } from './shipped.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const stem = name => name.slice(0, -5);
// A URL slug can discard an entire writing system or fall back to "project".
const match = name => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
const words = s => s.replace(/[^\S\n]+/g, ' ').replace(/[\p{Cc}&&[^\n]]/gv, '').replace(/ *\n */g, '\n').trim().slice(0, 4000);
const out = (id, why, left = []) => ({ id, state: 'out', why, left });

function signature(ext, bytes) {
  const head = bytes.toString('latin1', 0, 12), box = head.slice(4, 8);
  switch (ext) {
    case '.png': return head.startsWith('\x89PNG');
    case '.jpg': case '.jpeg': return head.startsWith('\xff\xd8\xff');
    case '.gif': return head.startsWith('GIF8');
    case '.webp': case '.wav': return head.startsWith('RIFF') && head.slice(8) === (ext === '.wav' ? 'WAVE' : 'WEBP');
    case '.avif': return box === 'ftyp' && ['avif', 'avis'].includes(head.slice(8));
    case '.mp4': return box === 'ftyp';
    case '.mov': return ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(box);
    case '.webm': return head.startsWith('\x1a\x45\xdf\xa3');
    case '.flac': return head.startsWith('fLaC');
    case '.mp3': return head.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 224) === 224);
    default: return false;
  }
}

// Manifests sit directly under root. Media paths start one level deeper.
// Check every component before opening (including pipes), then bound the
// read on the open descriptor even if a file grows while being copied.
function read(root, name, file) {
  const json = file === undefined, limit = json ? 10e6 : 100e6;
  const parts = json ? [name] : [stem(name), ...file.split('/')];
  let full = root, stat;
  for (const [i, part] of parts.entries()) {
    if (!part || part === '.' || part === '..' || /[\\:\0]/.test(part)) throw Error('unsafe file path');
    full = path.join(full, part);
    stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) throw Error('symbolic link');
    if (i < parts.length - 1 && !stat.isDirectory()) throw Error('expected a folder');
  }
  if (!stat.isFile()) throw Error('not a plain file');
  const fd = fs.openSync(full, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const s = fs.fstatSync(fd);
    // Node 22 on Windows can report different device numbers by path and by handle.
    const changed = process.platform === 'win32' ? stat.birthtimeMs !== s.birthtimeMs : stat.dev !== s.dev;
    if (!s.isFile() || stat.ino !== s.ino || changed) throw Error('file changed');
    if (s.nlink > 1) throw Error('hard link');
    if (s.size > limit) throw Error(`over ${limit / 1e6} MB`);
    const ext = json ? '' : path.extname(file).toLowerCase();
    if (ext === '.svg') throw Error('an SVG can carry scripts. Save it as a PNG');
    if (!json && !Object.hasOwn(TYPES, ext)) throw Error('unsupported file type');
    const bytes = Buffer.allocUnsafe(s.size);
    for (let pos = 0; pos < s.size;) {
      const n = fs.readSync(fd, bytes, pos, s.size - pos);
      if (!n) throw Error('file changed');
      pos += n;
    }
    if (!json && !signature(ext, bytes)) throw Error('file signature does not match ' + ext);
    return bytes;
  } finally { fs.closeSync(fd); }
}

function piece(root, name, card, value, previous) {
  const { id } = card;
  if (!object(value)) return out(id, 'expected an object');
  if (value.auto === true) return out(id, 'not chosen by hand');
  const { text = '', pics = [], links = [] } = value;
  if (typeof text !== 'string' || !Array.isArray(pics) || ('auto' in value && typeof value.auto !== 'boolean')) {
    return out(id, 'expected plain text, a list of pics and a boolean auto');
  }
  if (previous?.at) return { id, state: 'kept', left: [] };
  const left = [], selected = [];
  for (const pic of pics) {
    const { file, title = '', say = '' } = pic || {};
    if (typeof file !== 'string' || !file) { left.push({ file: '(unnamed)', why: 'missing file name' }); continue; }
    try {
      if (typeof title !== 'string' || typeof say !== 'string') throw Error('expected a text caption');
      const bytes = read(root, name, file);
      selected.push({ file, hash: hash(bytes), size: bytes.length, title: [words(title), words(say)].filter(Boolean).join(' — ') });
    } catch (e) { left.push({ file, why: e.code || e.message }); }
  }
  const chosen = words(text);
  if (left.length && !chosen && !selected.length) return out(id, 'no usable files or words', left);
  const fingerprint = hash(JSON.stringify([chosen, selected.map(p => [p.hash, p.title])]));
  if (left.length && previous?.import && previous.media?.length && previous.import !== fingerprint) {
    return out(id, 'kept the previous import because some files could not be read', left);
  }
  const entry = { import: fingerprint, auto: false, text: chosen || previous?.text || '' };
  const there = previous?.import === fingerprint && previous.media?.length === selected.length &&
    previous.media.every(m => fileFor(nameForStore(card.projectKey), m.file));
  const missingLinks = Array.isArray(links) ? links.filter(l => !card.links?.some(c => c.url === l?.href)).length : 0;
  return { id, state: there ? 'there' : 'new', entry, pics: selected, left, missingLinks,
    unfinished: card.state !== 'done', empty: !chosen && !pics.length };
}

// Same project directory component as shipped.js.
const nameForStore = key => key.replace(/[^\w.-]+/g, '-').replace(/^\.+/, '');

function judge(root, file, data) {
  const { project, name } = file;
  const skip = why => {
    file.why = why;
    return Object.keys(data).map(id => out(id, why));
  };
  if (file.why) return skip(file.why);
  let cards;
  try { cards = project.board.read(project).cards; }
  catch (e) { return skip(e.message); }
  const store = load(project.key), exact = new Map(), folded = new Map(), seen = new Set();
  for (const card of cards) {
    if (!card.id || card.state === 'planned') continue;
    exact.set(card.id, card);
    const lower = card.id.toLowerCase();
    folded.set(lower, folded.has(lower) ? null : card);
  }
  return Object.entries(data).map(([id, value]) => {
    const card = exact.get(id) || folded.get(id.toLowerCase());
    if (!card) return out(id, card === null ? 'ambiguous card number' : 'the board has no such card');
    if (seen.has(card.id) || (card.id !== id && Object.hasOwn(data, card.id))) return out(id, 'the same card appears twice');
    seen.add(card.id);
    return piece(root, name, { ...card, projectKey: project.key }, value, Object.hasOwn(store, card.id) ? store[card.id] : null);
  });
}

/** Read the source once for a preview. Only fingerprints and metadata survive it. */
export function plan(folder, projects, { as = [] } = {}) {
  const root = fs.realpathSync(folder);
  const names = fs.readdirSync(root).filter(n => !n.startsWith('.') && n.endsWith('.json')).sort();
  const aliases = new Map(), manifests = new Map(), targets = new Map();
  for (const pair of as) {
    const cut = pair.indexOf('='), source = pair.slice(0, cut), target = pair.slice(cut + 1);
    const name = source.endsWith('.json') ? source : source + '.json';
    const found = projects.filter(p => p.slug === target || p.name === target);
    if (cut < 1 || !names.includes(name) || found.length !== 1 || aliases.has(name)) {
      throw Error(`Check --as ${pair}. Give one file and one known project, once each.`);
    }
    aliases.set(name, found[0]);
  }
  const files = names.map(name => {
    const file = { name, pieces: [] };
    let data;
    try { data = JSON.parse(read(root, name)); }
    catch (e) { file.why = e instanceof SyntaxError ? 'not valid JSON' : e.code || e.message; return file; }
    if (!object(data)) { file.why = 'expected a JSON object'; return file; }
    if (Array.isArray(data.cards)) { file.why = 'this is a board. Use agenttales add'; return file; }
    manifests.set(name, data);
    const key = match(stem(name));
    const matches = aliases.has(name) ? [aliases.get(name)] : projects.filter(p =>
      key && [p.slug, p.name, p.path && path.basename(p.path)].some(s => s && match(s) === key));
    if (matches.length !== 1) file.why = matches.length ? 'matches more than one project' : 'fits no project';
    else {
      file.project = matches[0];
      const other = targets.get(file.project.key);
      if (other) other.why = file.why = 'two files match the same project';
      targets.set(file.project.key, file);
    }
    return file;
  });
  for (const file of files) {
    if (manifests.has(file.name)) file.pieces = judge(root, file, manifests.get(file.name));
  }
  return { root, files, readable: manifests.size };
}

// An automatic search may have started before we saved. Check the whole batch
// afterwards and retry lost writes once, respecting anything saved by hand.
export function verify(project, entries) {
  const { key } = project;
  const missing = () => {
    const store = load(key);
    return entries.filter(({ id, entry }) => !store[id]?.at && store[id]?.import !== entry.import);
  };
  const lost = missing();
  for (const { id, entry } of lost) {
    if (!load(key)[id]?.at) save(key, id, entry);
  }
  if (lost.length) {
    const failed = missing();
    if (failed.length) throw new Error(`${project.name}: could not save cards ${failed.map(p => p.id).join(', ')}. Try again.`);
  }
}

/** Reopen through the same checks. Publish a card only after all its files
 * have been copied. A later run can finish an interrupted batch. */
export function apply({ root, files }) {
  const errors = [], batches = [];
  let saved = 0;
  for (const { project, name, pieces } of files) {
    const entries = [];
    for (const { id, state, entry, pics } of pieces) {
      if (state !== 'new') continue;
      try {
        if (load(project.key)[id]?.at) continue;
        const media = pics.map(pic => {
          const bytes = read(root, name, pic.file);
          if (hash(bytes) !== pic.hash) throw Error(pic.file + ' changed. Try again.');
          const copy = keep(project.key, id, pic.file, bytes, pic.title);
          if (!copy) throw Error('could not copy ' + pic.file);
          return copy;
        });
        if (load(project.key)[id]?.at) continue;
        const stored = { ...entry, media };
        save(project.key, id, stored);
        entries.push({ id, entry: stored });
        saved++;
      } catch (e) { errors.push(`${name}, card ${id}: ${e.message}`); }
    }
    if (entries.length) batches.push({ project, entries });
  }
  for (const { project, entries } of batches) {
    try { verify(project, entries); } catch (e) { errors.push(e.message); }
  }
  if (errors.length) throw new AggregateError(errors, errors.join('\n'));
  return saved;
}

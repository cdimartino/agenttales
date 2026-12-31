/** Discover installed boards only. Their order determines who gets the first project address. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const text = x => typeof x === 'string' ? x : '';
export const links = list => Array.isArray(list) ? list.flatMap(item => {
  const { label, url } = item || {};
  return typeof label === 'string' && typeof url === 'string' && /^https?:\/\//i.test(url) && URL.canParse(url)
    ? [{ label, url }] : [];
}) : [];

export const boards = [];
const problems = [];
const files = fs.readdirSync(import.meta.dirname, { withFileTypes: true })
  .filter(f => f.isFile() && f.name !== 'index.js' && /^[\w-]+\.js$/.test(f.name)).map(f => f.name).sort();
for (const file of files) {
  try {
    const { default: b } = await import(`./${file}`);
    if (!b) throw Error('has no default export');
    for (const key of ['id', 'name']) if (typeof b[key] !== 'string' || !b[key].trim()) throw Error(`has no ${key}`);
    for (const key of ['find', 'stamp', 'read']) if (typeof b[key] !== 'function') throw Error(`has no ${key}()`);
    if (boards.some(other => other.id === b.id)) throw Error(`repeats the id “${b.id}”`);
    if (b.order !== undefined && !Number.isFinite(b.order)) throw Error('needs a number for order');
    boards.push(b);
  } catch (e) {
    const reason = e instanceof SyntaxError ? 'has a syntax error' : e?.message || 'could not load';
    problems.push({ board: file, problem: `src/boards/${file} ${reason}. docs/boards.md says what a board needs` });
  }
}
boards.sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || a.id.localeCompare(b.id));

export const slugify = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';

// Only known runtime errors, never a tool's own code or message.
export function runtimeCode(error) {
  const e = error?.cause || error;
  if (typeof e?.code !== 'string' || !/^[A-Z][A-Z0-9_]{2,40}$/.test(e.code)) return;
  if (e.code === 'ERR_SQLITE_ERROR' && Number.isInteger(e.errcode)) return e.code;
  if (Number.isInteger(e.errno) && ['ENOENT', 'EACCES', 'EPERM', 'EBUSY', 'ENOTDIR', 'EISDIR'].includes(e.code)) return e.code;
}

async function find(b, config, wait, previous) {
  let timer;
  try {
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('It took too long to answer')), wait);
    });
    const projects = await Promise.race([b.find(config, previous), late]);
    if (!Array.isArray(projects)) throw Error('Give a list of projects');
    return { projects };
  } catch (e) { return { problem: typeof e?.message === 'string' && e.message || 'Couldn’t find projects', code: runtimeCode(e) }; }
  finally { clearTimeout(timer); }
}

export function short(file) {
  const home = os.homedir();
  return file === home || file.startsWith(home + path.sep) ? '~' + file.slice(home.length) : file;
}

export function real(folder) {
  // Use the on-disk spelling when a lowercase address also resolves to a folder.
  try { return fs.realpathSync.native(folder); } catch { return path.resolve(folder); }
}

export async function findProjects(config, { wait = 10000, last = new Map() } = {}) {
  const unique = new Map();
  for (const folder of config.folders) {
    const key = real(folder);
    if (!unique.has(key)) unique.set(key, folder);
  }
  const folders = [...unique.values()];
  config = { ...config, folders };
  const left = [], raw = new Map(), matched = new Set();
  function address(name) {
    const base = slugify(name);
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = base + '-' + n;
    used.add(slug);
    return slug;
  }
  function omit(source, why, reason, fix) {
    const item = { name: source.name, board: source.board?.name || '', why, reason, fix };
    // Commands need the original key and path. Keep them out of both JSON interfaces.
    Object.defineProperty(item, 'source', { value: source });
    if (why === 'missing') item.where = short(source.path);
    left.push(item);
  }
  const found = [], errors = [...problems], used = new Set();
  const results = await Promise.all(boards.map(b => find(b, config, wait, last.get(b.id))));
  for (const [i, { projects: list, problem, code }] of results.entries()) {
    const board = boards[i];
    if (problem) errors.push({ board: board.name, problem, ...(code && { code }) });
    const projects = list || last.get(board.id) || [];
    raw.set(board.id, projects);
    const seen = new Set();
    for (const [index, p] of projects.entries()) {
      if (typeof p?.key !== 'string' || !p.key.startsWith(board.id + ':') || typeof p.name !== 'string' || !p.name.trim() ||
          !(p.path === null || typeof p.path === 'string' && path.isAbsolute(p.path))) {
        errors.push({ board: board.name, problem: `Project ${index + 1} needs a key, name and path` });
        continue;
      }
      if (p.path) seen.add(real(p.path));
      const own = config.projects[p.key] || {};
      const name = (text(own.name) || p.name).replace(/[\r\n\u2028\u2029]+/g, ' ');
      const project = { ...p, board, name, about: text(own.about || p.about), links: links(own.links || p.links) };
      if (own.hidden) omit(project, 'hidden', 'You hid this board.', p.path ? 'Run add in its folder or bring it back with' : 'Bring it back with');
      else if (p.away) omit(project, 'away', p.away, 'Open the project once in ' + board.name + '.');
      else found.push({ ...project, slug: address(name) });
    }
    if (!board.detects) continue;
    for (const f of folders) {
      if (seen.has(real(f))) { matched.add(f); continue; }
      try { if (!board.detects(f)) continue; }
      catch { continue; }
      matched.add(f);
      omit({ name: path.basename(f), board, path: f }, 'missing', problem || 'The tool found no project here.', 'Check the board in this folder, or forget it with');
    }
  }
  for (const f of folders) if (!matched.has(f)) {
    omit({ name: path.basename(f) || f, path: f }, 'missing',
      fs.existsSync(f) ? 'There’s no board in this folder now.' : 'The folder is gone.',
      'Restore it here or run add in its new folder. Forget the old folder with');
  }
  for (const item of left) {
    item.slug = address(item.name);
    if (item.why !== 'away') item.command = (item.why === 'hidden' ? 'add ' : 'remove ') + item.slug;
  }
  return { projects: found, problems: errors, left, raw };
}

export function boardFor(folder) {
  return boards.find(b => {
    try { return b.detects?.(path.resolve(folder)); } catch { return false; }
  }) || null;
}

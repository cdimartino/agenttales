import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { saveConfig, writeJson } from './config.js';

// Only the demo interprets numbers as days ago. Keep the sources reusable.
export const examples = path.resolve(import.meta.dirname, '../examples');

export function setUp(into, now = Date.now(), read = folder =>
  JSON.parse(fs.readFileSync(path.join(examples, folder, 'agenttales.json')))) {
  const folders = [];
  const entries = fs.readdirSync(examples, { recursive: true, withFileTypes: true });
  const sources = entries.filter(e => e.isFile() && e.name === 'agenttales.json')
    .map(e => path.relative(examples, e.parentPath)).sort();
  for (const name of sources) {
    const project = read(name);
    if (!project) continue;
    const folder = path.join(into, name);
    fs.cpSync(path.join(examples, name), folder, { recursive: true, filter: f => !fs.lstatSync(f).isSymbolicLink() });
    const file = path.join(folder, 'agenttales.json');
    for (const card of project.cards) {
      if (typeof card.waiting?.since === 'number') card.waiting.since = new Date(now - card.waiting.since * 864e5).toISOString();
      for (const key of ['startedAt', 'finishedAt']) {
        if (typeof card[key] === 'number') card[key] = new Date(now - card[key] * 864e5).toISOString();
      }
    }
    fs.writeFileSync(file, JSON.stringify(project));
    folders.push(folder);
  }
  return folders;
}

const marker = 'made-by-agenttales-demo.json';
const prefix = 'agenttales-demo-';
const stat = file => fs.lstatSync(file, { throwIfNoEntry:false });
const owned = s => s && (!process.getuid || s.uid === process.getuid());
const identity = s => [s.dev, s.ino, s.birthtimeMs].join(':');
export let madeUp;

// Never construct a deletion path from the contents of a mark. Walk real entries,
// counting even empty directories. A link or special file keeps the entire project.
function inventory(dir) {
  const files = Object.create(null);
  function visit(folder) {
    for (const name of fs.readdirSync(folder).sort()) {
      const file = path.join(folder, name), key = path.relative(dir, file), s = stat(file);
      if (!owned(s)) return false;
      if (s.isDirectory()) {
        files[key] = 'directory';
        if (!visit(file)) return false;
      } else if (s.isFile() && s.nlink === 1) {
        files[key] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      } else return false;
    }
    return true;
  }
  return visit(dir) ? { ...files } : null;
}

function mark(dir, folders, command) {
  const root = path.join(dir, 'projects');
  const files = Object.fromEntries(fs.readdirSync(root).map(name => [name, inventory(path.join(root, name))]));
  // These are the only store keys the file boards can write (see shipped.js).
  const stores = folders.map(f => ('file:' + f).replace(/[^\w.-]+/g, '-'));
  const data = { stores, id:randomUUID(), folder:fs.realpathSync.native(dir), identity:identity(stat(dir)),
    home:identity(stat(path.join(dir, 'home'))), pid:process.pid, started:Date.now(), port:null, files };
  const file = path.join(dir, marker);
  writeJson(file, data);
  madeUp = { id:data.id, command };
  return port => writeJson(file, { ...data, port });
}

function readMark(dir) {
  try {
    const root = stat(dir);
    if (!owned(root) || !root.isDirectory()) return;
    const file = path.join(dir, marker), s = stat(file);
    if (!owned(s) || !s.isFile() || s.nlink !== 1) return;
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (m.folder === fs.realpathSync.native(dir) && m.identity === identity(root) &&
        typeof m.home === 'string' && /^[a-f0-9-]{36}$/.test(m.id) &&
        Number.isSafeInteger(m.pid) && m.pid > 0 && Number.isFinite(m.started) &&
        (m.port === null || Number.isInteger(m.port) && m.port > 0 && m.port <= 65535) &&
        Array.isArray(m.stores) && m.files && typeof m.files === 'object' && !Array.isArray(m.files)) return m;
  } catch { /* Missing, damaged or unreadable marks confer no permission. */ }
}

async function running(m) {
  try { process.kill(m.pid, 0); }
  catch (e) { return e.code !== 'ESRCH'; }
  if (!m.port) return Date.now() - m.started < 60000;
  const signal = AbortSignal.timeout(2000);
  try {
    const response = await fetch(`http://127.0.0.1:${m.port}/api/projects`, { redirect:'error', signal });
    const data = await response.json();
    return data.projects?.some(p => p.madeUp?.id === m.id);
  } catch {
    // If the process is still alive it might also be busy finishing a copy on exit.
    return true;
  }
}

function size(dir) {
  const s = stat(dir);
  if (!s) return 0;
  return s.isDirectory() ? fs.readdirSync(dir).reduce((n, f) => n + size(path.join(dir, f)), 0) : s.size;
}

function takeAway(dir, m, say) {
  const projects = path.join(dir, 'projects'), home = path.join(dir, 'home');
  const remove = file => fs.rmSync(file, { recursive:true, force:true, maxRetries:5 });
  const keep = file => say('Kept ' + file + ' because it changed or was not made by the demo.');
  const empty = folder => { if (!fs.readdirSync(folder).length) fs.rmdirSync(folder); };
  if (stat(projects)?.isDirectory()) {
    for (const name of fs.readdirSync(projects)) {
      const folder = path.join(projects, name);
      if (stat(folder)?.isDirectory() && Object.hasOwn(m.files, name) && m.files[name] &&
          isDeepStrictEqual(inventory(folder), m.files[name])) remove(folder);
      else keep(folder);
    }
    empty(projects);
  } else if (stat(projects)) keep(projects);

  // Only this isolated home receives changing settings, answers and evidence.
  function clearCache(cache) {
    for (const key of fs.readdirSync(cache)) {
      const store = path.join(cache, key);
      if (!m.stores.includes(key) || !stat(store)?.isDirectory()) { keep(store); continue; }
      for (const name of fs.readdirSync(store)) {
        const file = path.join(store, name);
        const copy = /^[\w.-]+-[a-f0-9]{12}\.\w+$/.test(name);
        const index = /^shipped\.json(\.lock|\.\d+\.new)?$/.test(name);
        if ((copy || index) && stat(file)?.isFile()) remove(file);
        else keep(file);
      }
      empty(store);
    }
    empty(cache);
  }
  const s = stat(home);
  if (s?.isDirectory() && identity(s) === m.home) {
    for (const name of fs.readdirSync(home)) {
      const file = path.join(home, name);
      if (name === 'shipped' && stat(file)?.isDirectory()) clearCache(file);
      else if (/^(config|answers)\.json(\.\d+\.new)?$/.test(name) && stat(file)?.isFile()) remove(file);
      else keep(file);
    }
    empty(home);
  } else if (s) keep(home);
  for (const name of fs.readdirSync(dir)) {
    if (![marker, 'home', 'projects'].includes(name)) keep(path.join(dir, name));
  }
  fs.unlinkSync(path.join(dir, marker));
  empty(dir);
}

export async function removeDemos(say) {
  let found = false;
  for (const name of fs.readdirSync(os.tmpdir())) {
    if (!name.startsWith(prefix)) continue;
    const dir = path.join(os.tmpdir(), name), m = readMark(dir);
    if (!m) { say('Left alone because it has no valid demo mark: ' + dir); continue; }
    found = true;
    if (await running(m)) {
      say(`A demo is running${m.port ? ' at http://localhost:' + m.port : ''}. Press Ctrl+C where you started it to remove its projects.`);
      continue;
    }
    if (readMark(dir)?.id !== m.id) continue;
    const names = Object.keys(m.files);
    say(`Removing unchanged demo projects and settings from ${dir} (${names.length} projects, ${(size(dir) / 1e6).toFixed(1)} MB): ${names.join(', ')}`);
    takeAway(dir, m, say);
    say('Removed the unchanged demo files.');
  }
  if (!found) say('There is no demo to remove.');
}

export async function withDemo(command, run, say) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  let ready;
  try {
    process.env.AGENTTALES_HOME = path.join(dir, 'home');
    process.env.KANGENTIC_DATA_DIR = path.join(dir, 'none');
    const folders = setUp(path.join(dir, 'projects'));
    saveConfig({ folders });
    ready = mark(dir, folders, command);
    return await run(ready);
  } finally {
    const m = readMark(dir);
    if (m && m.id === madeUp?.id) takeAway(dir, m, say);
    else if (!ready) fs.rmSync(dir, { recursive:true, force:true, maxRetries:5 });
    else say('Kept ' + dir + ' because its demo mark changed.');
    madeUp = undefined;
  }
}

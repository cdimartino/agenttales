/** Keeps a current picture of every project. A board that can't be read keeps its last good copy. */
import fs from 'node:fs';
import path from 'node:path';
import { findProjects, runtimeCode, links, text } from './boards/index.js';
import { looked, me, settings } from './first-run.js';
import { configFile } from './config.js';
import { collect } from './shipped.js';

const EVERY = 3000, FIND_EVERY = 30000, SHIP_EVERY = 20000;

// Load each part's optional server module once. page(project, board) stays synchronous.
const web = path.join(import.meta.dirname, '../web'), fields = [];
for (const dir of fs.readdirSync(web, { withFileTypes: true })) {
  if (!dir.isDirectory() || !/^[\w-]+(\.[\w-]+)*$/.test(dir.name)) continue;
  const file = path.join(web, dir.name, 'data.js');
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) {
    const part = await import(`../web/${dir.name}/data.js`);
    fields.push(part);
  }
}

function immediate(project, method) {
  const value = project.board[method](project);
  if (typeof value?.then !== 'function') return value;
  // A mistaken async reader may reject long after this poll has ended.
  Promise.resolve(value).catch(() => {});
  throw Error(`${project.board.name} must return ${method}() results immediately`);
}

// Check the fields used across projects before replacing the last good copy.
const optionalText = x => x == null || typeof x === 'string';
function validCard(c) {
  return typeof c?.title === 'string' && typeof c.id === 'string' && ['todo', 'doing', 'done', 'planned'].includes(c.state) &&
    typeof c.working === 'boolean' && optionalText(c.finishedAt) &&
    (c.waiting == null || typeof c.waiting.text === 'string' && optionalText(c.waiting.since));
}

function readBoard(project) {
  const board = immediate(project, 'read');
  if (!Array.isArray(board?.cards) || !Array.isArray(board.steps) || !Number.isFinite(board.ideas))
    throw Error(`${project.board.name} must give lists of cards and steps and a count of ideas`);
  const bad = board.cards.findIndex(c => !validCard(c));
  if (bad !== -1) throw Error(`Check card ${bad + 1} in ${project.board.name}. Its details are missing or invalid`);
  board.steps = board.steps.filter(x => typeof x === 'string');
  for (const c of board.cards) {
    for (const k of ['group', 'step', 'summary', 'startedAt']) if (k in c) c[k] = text(c[k]);
    c.links = links(c.links);
    if (c.waiting) {
      if ('links' in c.waiting) c.waiting.links = links(c.waiting.links);
      for (const k of ['detail', 'act']) if (k in c.waiting) c.waiting[k] = text(c.waiting[k]);
    }
  }
  return board;
}

function settingsStamp() {
  try { const s = fs.statSync(configFile()); return s.size + '-' + s.mtimeMs; }
  catch { return ''; }
}

export class Watch {
  state = new Map(); left = []; problems = []; found = 0;
  constructor(say = () => {}) { this.say = say; }

  async find(config) {
    if (this.finding) return this.finding;
    this.found = Date.now();
    this.settings = settingsStamp();
    try {
      this.finding = this.discover(config || settings());
      await this.finding;
    } catch {
      this.problems = [{ board: 'Settings', problem: 'Check config.json or move it aside, then run doctor' }];
    } finally { this.finding = null; }
  }
  async discover(config) {
    const { projects, problems, raw, left } = await findProjects(config, { last: this.raw });
    this.problems = problems; this.raw = raw; this.left = left;
    this.looked = projects.length ? undefined : looked(config);
    // Mixed lists need a working restore command without disclosing the installation path.
    this.launch = projects.length && left.length ? (me().startsWith('node ') ? 'node bin/agenttales.js' : me()) : undefined;
    const now = new Map(projects.map(p => [p.slug, p]));
    for (const k of this.state.keys()) if (!now.has(k)) this.state.delete(k);
    for (const [k, p] of now) { const s = this.state.get(k); if (s && s.project.key === p.key) s.project = p; else this.state.set(k, { project: p, board: null, stamp: null, problem: null, checked: null }); }
  }
  read(s) {
    try {
      const stamp = immediate(s.project, 'stamp');
      if (typeof stamp !== 'string') throw Error(`${s.project.board.name} must give a text stamp for this project`);
      // Windows can defer a write timestamp until the writer closes its handle.
      const stale = process.platform === 'win32' && Date.now() - s.lastRead >= 30000;
      if (stamp !== s.stamp || !s.board || s.problem || stale) {
        s.board = readBoard(s.project);
        s.stamp = stamp;
        s.lastRead = Date.now();
      }
      s.problem = null; s.code = undefined;
    } catch (e) {
      const problem = typeof e?.message === 'string' && e.message.trim() || `Check that ${s.project.board.name} can open this project`;
      if (s.problem !== problem) this.say(`${s.project.name}: ${problem}`);
      s.problem = problem; s.code = runtimeCode(e);
    }
    s.checked = Date.now();
  }
  async start() {
    await this.find(); for (const s of this.state.values()) this.read(s);
    this.timers = [
      setInterval(async () => {
        if (!this.finding && (Date.now() - this.found > FIND_EVERY || settingsStamp() !== this.settings)) await this.find();
        for (const s of this.state.values()) this.read(s);
      }, EVERY),
      setInterval(() => this.ship(), SHIP_EVERY)];
    this.ship();
  }
  ship() {
    return this.shipping ??= this.collectResults().finally(() => { this.shipping = null; });
  }
  async collectResults() {
    for (const s of [...this.state.values()]) if (s.board) {
      if (this.stopped) break;
      try { await collect(s.project, s.board.cards); }
      catch (e) { this.say(`${s.project.name}: ${e.message}`); }
    }
  }
  stop() {
    this.stopped = true;
    this.timers?.forEach(clearInterval);
    return this.shipping;
  }

  /** Short figures for the list, the command line and other tools. */
  projects() { return [...this.state.values()].map(s => s.project); }
  fields(which,s,b) {
    const all = this.projects();
    return Object.assign({}, ...fields.map(part => part[which]?.(s.project,b,all)));
  }
  summary(s) {
    const c = s.board?.cards || [], n = k => c.filter(x => x.state === k).length, asks = c.filter(x => x.waiting);
    let newest = -Infinity, calendarDay = false;
    for (const card of c) for (const date of [card.finishedAt, card.startedAt, card.waiting?.since]) {
      if (typeof date !== 'string') continue;
      const time = Date.parse(date);
      if (time > newest) {
        newest = time;
        calendarDay = /^\d{4}-\d\d-\d\d$/.test(date);
      }
    }
    const changed = Number.isFinite(newest) ? new Date(newest).toISOString() : null;
    return {
      changed: calendarDay ? changed.slice(0, 10) : changed,
      slug: s.project.slug, name: s.project.name, about: s.project.about, board: s.project.board.name, done: s.board ? n('done') : null, total: s.board ? c.length : null, doing: n('doing'), working: c.filter(x => x.working).length,
      waiting: asks.length, you: asks.length > 1 ? `${asks.length} cards need you` : asks[0]?.title || null, last: c.map(x => x.finishedAt || '').sort().at(-1) || null, problem: s.problem, updated: s.checked && new Date(s.checked).toISOString(),
      ...this.fields('summary',s,s.board),
    };
  }
  page(s) {
    const b = s.board || { cards: [], steps: [], ideas: 0 };
    return {
      others: [...this.state.values()].filter(x => x !== s).map(x => {
        const { name, slug, waiting } = this.summary(x);
        return { name, slug, waiting };
      }),
      ...this.summary(s), links: s.project.links, steps: b.steps, ideas: b.ideas, canAnswer: !!s.project.board.canAnswer, goes: s.project.board.goes,
      cards: b.cards.map(({ id, title, state, group, step, working, startedAt, finishedAt, links, waiting }) => ({ id, title, state, group, step, working, startedAt, finishedAt, links, waiting })),
      ...this.fields('page',s,b),
    };
  }
}

/** The simplest board: an agenttales.json in the project's folder. Any tool, script or agent can write one. */
import fs from 'node:fs';
import { readText as bounded } from '../read.js';
import path from 'node:path';
import { approvalColumn, choices, signOff } from '../choices.js';

function waiting(w, step, steps) {
  if (!w) return null;
  const text = String(w.text || w), items = choices(w.choices);
  const act = String(w.act || (approvalColumn(step) || signOff(text, items, steps) ? 'Open the card on the board to do this.' : ''));
  return { text, detail: w.detail || '', since: w.since, links: w.links || [], act, choices: act ? [] : items };
}

const NAME = 'agenttales.json';
const readText = file => bounded(file).replace(/^\uFEFF/, '');
const STATES = ['done', 'doing', 'todo', 'planned'];
function access(p, read) {
  try { return read(path.join(p.path, NAME)); }
  catch (cause) { throw new Error(`${NAME} can’t be read. Check that it’s still there and you can open it`, { cause }); }
}

export default {
  order: 90, id: 'file', name: 'agenttales.json',
  start: 'Put agenttales.json in your project folder and run {add} there.',
  detects: folder => fs.existsSync(path.join(folder, NAME)),
  find: config => config.folders.filter(f => fs.existsSync(path.join(f, NAME))).map(f => {
    let j = {}; try { j = JSON.parse(readText(path.join(f, NAME))) || {}; } catch { /* read() says what is wrong */ }
    return { key: `file:${f}`, name: (typeof j.name === 'string' ? j.name.trim() : '') || path.basename(f), about: j.about, links: j.links, path: f };
  }),
  stamp: p => { const s = access(p, fs.statSync); return `${s.mtimeMs}-${s.size}`; },
  read(p) {
    const text = access(p, readText);
    let j;
    try { j = JSON.parse(text); }
    catch (cause) {
      const line = /line (\d+)/.exec(cause.message)?.[1];
      throw new Error(`Check the JSON in ${NAME}${line ? ' at line ' + line : ''}`, { cause });
    }
    if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error(`${NAME} needs one object with a list of cards`);
    if (j.steps !== undefined && !Array.isArray(j.steps)) throw new Error(`${NAME} needs a list called "steps"`);
    if (!Array.isArray(j.cards)) throw new Error(`${NAME} needs a list called "cards"`);
    const steps = (j.steps || []).filter(x => typeof x === 'string'), root = fs.realpathSync.native(p.path);
    function pictures(list) {
      if (!Array.isArray(list)) return [];
      return list.flatMap(x => {
        try {
          const file = fs.realpathSync.native(path.resolve(root, x.file || x));
          const rel = path.relative(root, file);
          if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) return [];
          return [{ file, title: typeof x.title === 'string' ? x.title : '' }];
        } catch { return []; }
      });
    }
    return {
      steps, ideas: j.ideas || 0,
      cards: j.cards.map((c, i) => {
        if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error(`Card ${i + 1} needs an object with a title and state`);
        if (!STATES.includes(c.state)) throw new Error(`Card ${c.id ?? i + 1} needs a state: ${STATES.join(', ')}`);
        return {
          id: String(c.id ?? i + 1), title: String(c.title || `Card ${c.id ?? i + 1}`), state: c.state, group: c.group || '', step: c.step || '',
          working: !!c.working, startedAt: c.startedAt, finishedAt: c.finishedAt, summary: c.summary || '', links: c.links || [],
          waiting: waiting(c.waiting, typeof c.step === 'string' ? c.step : '', steps),
          // A picture can arrive after the JSON. Resolve and check paths on each collection.
          evidence: { get files() { return pictures(c.pictures); } },
        };
      }),
    };
  },
};

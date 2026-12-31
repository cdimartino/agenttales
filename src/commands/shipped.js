import fs from 'node:fs';
import { findProjects } from '../boards/index.js';
import { loadConfig } from '../config.js';
import { mainCheckout, sameFolder } from '../git.js';
import { keep, load, save, tidy } from '../shipped.js';
import { fail, out } from '../cli.js';

export const order = 70;
export const help = `  agenttales shipped <card>     save what a finished card delivered. For agents, and for you
      --say "Plain words"      or --say-file notes.md
      --show shot.png="What it shows"      as many as you like
      --project <name>         when you aren't in the project's folder`;
export const options = { say: { type: 'string' }, 'say-file': { type: 'string' }, show: { type: 'string', multiple: true }, project: { type: 'string' } };

/** Saves what a card delivered. Works from an agent's worktree: the project is found through git. */
export async function run(v, [card]) {
  if (!card) return fail('Say which card: agenttales shipped 42 --say "What is different now"');
  const { projects } = await findProjects(loadConfig()), here = mainCheckout(process.cwd());
  const p = v.project ? projects.find(p => [p.slug, p.name].includes(v.project)) : projects.find(p => p.path && sameFolder(p.path, here));
  if (!p) return fail(v.project ? `There's no project called "${v.project}".` : 'This folder isn\'t one of your projects. Add --project <name>.');
  const id = String(card).replace(/^#/, ''), known = p.board.read(p).cards.find(c => c.id.toLowerCase() === id.toLowerCase());
  if (!known) return fail(`${p.name} has no card ${id}.`);
  const text = tidy(v['say-file'] ? fs.readFileSync(v['say-file'], 'utf8') : v.say || ''), media = [];
  for (const s of v.show || []) {
    const i = s.indexOf('='), file = fs.existsSync(s) || i < 0 ? s : s.slice(0, i), title = file === s ? undefined : s.slice(i + 1);
    if (!fs.existsSync(file)) return fail(`There's no file at ${file}`);
    const m = keep(p.key, known.id, file, fs.readFileSync(file), title); if (!m) return fail(`${file} isn't a picture, film or sound that a browser can show, or it's over 100 MB.`);
    media.push(m);
  }
  if (!text && !media.length) return fail('Give it something to save: --say "Plain words", or --show picture.png="What it shows".');
  const old = load(p.key)[known.id] || {};
  save(p.key, known.id, { text: text || old.text || '', media: media.length ? media : old.media || [], at: new Date().toISOString() });
  out(`Saved for ${p.name}, card ${known.id}: ${[text && 'a description', media.length && `${media.length} file${media.length > 1 ? 's' : ''}`].filter(Boolean).join(' and ')}.`);
}

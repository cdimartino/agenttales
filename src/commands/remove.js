import { findProjects, real } from '../boards/index.js';
import { saveConfig } from '../config.js';
import { me, settings } from '../first-run.js';
import { fail, out } from '../cli.js';

export const order = 40;
export const help = `  agenttales remove <project>   hide a board, or forget an already hidden folder`;

export async function run(v, [name]) {
  if (!name) return fail('Say which project to stop showing.');
  const c = settings(), { projects, left } = await findProjects(c);
  const all = [...projects, ...left], addressed = all.find(x => x.slug === name);
  const matches = addressed ? [addressed] : all.filter(x => x.name === name);
  if (matches.length > 1) return fail('Choose a board by its address: ' + matches.map(x => x.slug).join(', '));
  const [p] = matches;
  if (!p) return fail(`There's no project called "${name}". You have: ${all.map(x => x.slug).join(', ') || 'none'}`);
  const source = p.source || p;
  const added = source.board?.detects && source.path && c.folders.some(f => real(f) === real(source.path));
  if (p.why === 'missing' || p.why === 'hidden') {
    if (p.why === 'hidden' && !added) {
      out(p.name + ' is already hidden. ' + p.board + ' still knows it. Bring it back with ' + me() + ' add ' + p.slug);
      return;
    }
    if (projects.some(x => x.board.detects && x.path && real(x.path) === real(source.path)))
      return fail('Another board still uses this folder. Hide it before forgetting the folder.');
    c.folders = c.folders.filter(f => real(f) !== real(source.path));
    if (source.key) delete c.projects[source.key].hidden;
    saveConfig(c);
    out('Forgot the folder for ' + p.name + '. Nothing in it was changed.');
    return;
  }
  c.projects[source.key] = { ...c.projects[source.key], hidden: true };
  saveConfig(c);
  const hidden = (await findProjects(c)).left.find(x => x.source.key === source.key);
  out(p.name + ' is hidden. Nothing in the project was changed. Bring it back with ' + me() + ' add ' + (hidden?.slug || p.slug));
  if (added) out('To forget its folder, run ' + me() + ' remove ' + (hidden?.slug || p.slug));
}

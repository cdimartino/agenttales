import fs from 'node:fs';
import path from 'node:path';
import { boardFor, findProjects, real } from '../boards/index.js';
import { saveConfig } from '../config.js';
import { looked, me, settings } from '../first-run.js';
import { fail, out } from '../cli.js';

export const order = 30;
export const help = `  agenttales add [folder|name]  watch a project or bring it back`;

export async function run(v, [target = '.']) {
  const f = path.resolve(target), c = settings();
  const directory = fs.statSync(f, { throwIfNoEntry: false })?.isDirectory();
  const board = directory && boardFor(f);
  const location = real(f);
  // Include returning folders in discovery so their old hidden keys are visible.
  if (board && !c.folders.some(x => real(x) === location)) c.folders.push(f);
  const { projects, left } = await findProjects(c);
  const hidden = left.filter(x => x.why === 'hidden');
  const here = p => p.path && real(p.path) === location;
  let restore = directory ? hidden.filter(x => here(x.source)) : [];
  if (!board && !restore.length) {
    const shown = projects.find(here);
    if (shown) { out(shown.name + ' is already shown.'); return; }
    const away = left.find(x => x.why === 'away' && here(x.source));
    if (away) return fail(away.reason + ' ' + away.fix);
    // An unrelated directory such as a clone's docs/ must not mask an address.
    const addressed = hidden.find(x => x.slug === target);
    restore = addressed ? [addressed] : hidden.filter(x => x.name === target);
    if (restore.length > 1) return fail('Choose a board by its address: ' + restore.map(x => x.slug).join(', '));
    if (!restore.length) {
      if (!directory) return fail("There's no folder or hidden project called " + target);
      for (let p = path.dirname(f); p !== path.dirname(p); p = path.dirname(p)) {
        if (boardFor(p)) return fail('A board was found in ' + p + '. Run ' + me() + ' add there.');
      }
      return fail('No board was found in ' + f + '.\n' + looked(c).tools.map(b => b.name + ': ' + b.start).join('\n'));
    }
  }
  for (const x of restore) delete c.projects[x.source.key].hidden;
  saveConfig(c);
  if (board) out(`Watching ${path.basename(f)} (${board.name}).`);
  for (const x of restore) out('Showing ' + x.name + ' again.');
  out('Look for it on All boards in a few seconds. To open the page, run ' + me());
}

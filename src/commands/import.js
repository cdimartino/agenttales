import { findProjects } from '../boards/index.js';
import { fail, out } from '../cli.js';
import { loadConfig } from '../config.js';
import { apply, plan } from '../import.js';

export const order = 75;
export const help = `  agenttales import <folder>    preview work chosen by hand elsewhere
      --yes                    bring it in
      --as <file>=<project>    when the file and project have different names`;
export const options = { yes: { type: 'boolean' }, as: { type: 'string', multiple: true } };

const clean = s => String(s).replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu, ' ');
const say = s => out(clean(s));
const count = (n, what) => n + ' ' + what + (n === 1 ? '' : 's');
const ids = pieces => pieces.map(p => p.id || '(empty id)').join(', ');

function describe({ name, project, pieces, why }, projects) {
  out('');
  if (why) {
    say(`${name}: ${why}.` + (pieces.length ? ` Left out ${count(pieces.length, 'piece')}: ${ids(pieces)}` : ''));
    if (!project && pieces.length) {
      say(`  Say which one with --as ${name.slice(0, -5)}=<project>. You have: ${projects.map(p => p.slug).join(', ') || 'no projects'}`);
    }
    return;
  }
  say(`${project.name}, from ${name}`);
  const { new: fresh = [], there = [], kept = [], out: skipped = [] } = Object.groupBy(pieces, p => p.state);
  const media = fresh.flatMap(p => p.pics), bytes = media.reduce((n, m) => n + m.size, 0);
  const empty = fresh.filter(p => p.empty).length;
  const size = bytes < 1000 ? count(bytes, 'byte') : bytes < 1e6 ? Math.round(bytes / 1000) + ' kB' : (bytes / 1e6).toFixed(1) + ' MB';
  say(`  To bring in: ${fresh.length}, with ${count(media.length, 'file')} (${size}).`);
  if (empty) say(`    ${empty} chosen to show nothing`);
  const unfinished = fresh.filter(p => p.unfinished).length;
  if (unfinished) say(`    ${unfinished} unfinished. These will appear when done.`);
  say(`  Already there: ${there.length}`);
  say(`  Kept, saved with "agenttales shipped": ${kept.length}`);
  say(`  Left out: ${skipped.length}`);
  for (const [reason, group] of Map.groupBy(skipped, p => p.why)) say(`    ${ids(group)}: ${reason}`);
  const left = pieces.flatMap(p => p.left.map(l => `    ${p.id}, ${l.file}: ${l.why}`));
  if (left.length) { say(`  Files left out: ${left.length}`); left.forEach(say); }
  const missing = pieces.reduce((n, p) => n + (p.missingLinks || 0), 0);
  if (missing) say(`  Links missing from the board and left out: ${missing}`);
}

export async function run(v, args) {
  if (args.length !== 1) return fail('Give one folder: agenttales import <folder>');
  try {
    const { projects, problems } = await findProjects(loadConfig());
    for (const { board, problem } of problems) say(`${board}: ${problem}`);
    const preview = plan(args[0], projects, v);
    const total = preview.files.reduce((n, f) => n + f.pieces.length, 0);
    say(`${count(total, 'piece')} in ${count(preview.files.length, 'file')}.`);
    for (const file of preview.files) describe(file, projects);
    out('');
    if (!preview.readable) return fail('No readable piece files. Give a folder of <project>.json files.');
    if (!v.yes) { out('Nothing has been changed. Add --yes to do it.'); return; }
    say(`Brought in ${count(apply(preview), 'piece')}.`);
  } catch (e) {
    return fail(e instanceof AggregateError ? e.errors.map(clean).join('\n') : clean(e.message));
  }
}

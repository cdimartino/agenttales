import { notices, settings } from '../first-run.js';
import { Watch } from '../watch.js';
import { printable } from '../words.js';
import { out } from '../cli.js';

export const order = 50;
export const help = `  agenttales status [--json]    the same figures as text`;
export const options = { json: { type: 'boolean' } };

export async function run(v) {
  const w = new Watch(); await w.find(settings()); const L = [...w.state.values()].map(s => { w.read(s); return w.summary(s); });
  if (v.json) out(printable(JSON.stringify({ projects: L, left: w.left, problems: w.problems }, null, 2), true));
  else {
    for (const p of L) out(`${p.name}: ${p.problem || `${p.done} of ${p.total} done${p.working ? `, ${p.working} being worked on` : ''}${p.doing - p.working ? `, ${p.doing - p.working} paused` : ''}`}${p.you ? `\n  For you: ${p.you.replace(/[\r\n]+/g, ' ')}` : ''}`);
    notices(w).forEach(out);
  }
  return L.some(p => p.problem) || w.problems.length ? 1 : 0;
}

import path from 'node:path';
import { load, looking } from '../../src/shipped.js';

const skill = path.resolve(import.meta.dirname, '../../skills/show-what-shipped');

export function page(project, { cards }) {
  const have = load(project.key);
  if (looking(project, cards, have)) return {};
  // A board summary alone doesn't tell us that the agent knows how to save a result.
  if (Object.values(have).some(e => e?.at || e?.import || e?.text || (e?.media?.length && e.auto === false))) return {};
  if (!cards.some(c => c.state === 'done' && !have[c.id]?.media?.length)) return {};
  return { nudge: true, skill };
}

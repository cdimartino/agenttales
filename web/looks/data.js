import { me } from '../../src/first-run.js';
import { lookFor, request } from '../../src/looks.js';

const command = me();

export function page(project, board, all) {
  const look = lookFor(project,all);
  const data = { look };
  if (look.from === 'name') data.ask = look.off ? command + ' look on ' + project.slug : request(command,project.slug);
  for (const k of ['name','about','links']) if (k in look) data[k] = look[k];
  return data;
}

export function summary(project, board, all) {
  const { look, ask, ...data } = page(project,board,all);
  const { from, version, scheme, vars, map, mark, pattern } = look;
  return { ...data, look:{ from, version, scheme, vars, map, mark, pattern } };
}

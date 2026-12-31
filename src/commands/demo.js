import path from 'node:path';
import { out } from '../cli.js';
import { me } from '../first-run.js';
import { removeDemos, setUp, withDemo } from '../demo.js';
import { open } from './open.js';

export const order = 20;
export const help = `  agenttales demo               open it with three made-up projects. Ctrl+C removes them
  agenttales demo --remove      clear marked leftovers in this terminal’s temporary folder`;
export const options = { remove: { type: 'boolean' } };

export const demoFolders = dir => setUp(path.join(dir, 'projects'));

export async function run(v) {
  if (v.remove) return removeDemos(out);
  const command = me() + ' demo --remove';
  return withDemo(command, ready => open({ ...v, port: v.port ?? '0' }, port => {
    ready(port);
    out('These projects are made up. Stopping the demo removes them. If any are left behind, run:');
    out(command);
  }), out);
}

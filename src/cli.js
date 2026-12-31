/** commands/<name>.js exports order, help and run(values, rest), optionally
 * options for parseArgs and check() returning [{ ok, say }] for doctor. */
import { printable } from './words.js';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { home, readJson } from './config.js';

export const ROOT = path.join(import.meta.dirname, '..');
export const version = () => readJson(path.join(ROOT, 'package.json'), {}).version;
export const out = s => process.stdout.write(printable(s) + '\n');
process.stdout.on('error', e => { if (e.code === 'EPIPE') process.exit(0); throw e; }); // piped into head
export const fail = s => { process.stderr.write(printable(s) + '\n'); return 1; };

export async function commands() {
  const entries = [];
  for (const file of fs.readdirSync(path.join(import.meta.dirname, 'commands'), { withFileTypes: true })) {
    if (!file.isFile() || !/^[\w-]+\.js$/.test(file.name)) continue;
    entries.push([file.name.slice(0, -3), await import(`./commands/${file.name}`)]);
  }
  return new Map(entries.sort(([a, x], [b, y]) => x.order - y.order || a.localeCompare(b)));
}

function options(list) {
  const result = Object.create(null), owners = new Map();
  function add(name, fields) {
    for (const [key, spec] of Object.entries(fields || {})) {
      if (owners.has(key) && !isDeepStrictEqual(result[key], spec)) {
        throw new Error(`${owners.get(key)} and ${name} disagree about --${key}`);
      }
      result[key] = spec;
      owners.set(key, name);
    }
  }
  add('agenttales', { help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } });
  for (const [name, command] of list) add(name, command.options);
  return result;
}

function help(list) {
  return `AgentTales shows what your coding agents finished, what they're doing and what they need from you.

${[...list.values()].map(command => command.help).join('\n')}

  --port <number>   --no-open   --read-only   --version

Everything stays on this computer. Settings and copies are in ${home()}`;
}

export async function main(argv) {
  const list = await commands();
  let o;
  try {
    o = parseArgs({ args: argv, allowPositionals: true, options: options(list) });
  } catch (e) { return fail(`${e.message}\nRun "agenttales --help" to see what it can do.`); }
  const { values: v, positionals: [cmd = 'open', ...rest] } = o;
  if (v.version) { out(version()); return 0; }
  if (v.help || cmd === 'help') { out(help(list)); return 0; }
  const command = list.get(cmd);
  if (!command) return fail(`There's no "${cmd}" command. Run "agenttales --help" to see what there is.`);
  try { return await command.run(v, rest) ?? 0; } catch (e) { return fail(process.env.AGENTTALES_DEBUG ? e.stack : e.message); }
}

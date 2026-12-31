import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { out, version } from '../cli.js';
import { readJson } from '../config.js';
import { marker, startScript } from './files.js';
import { answers } from './keeper.js';
import { executable, programs } from './places.js';
import { system } from './systems.js';

const stat = file => fs.lstatSync(file, { throwIfNoEntry: false });
const read = file => fs.readFileSync(file, 'utf8');
const say = (p, line) => (p.out || out)(line);

function inspect(p) {
  if (stat(p.dir)?.isSymbolicLink()) throw new Error(`Leaving the link ${p.dir} alone.`);
  const present = p.files.filter(f => stat(f));
  for (const file of present) {
    if (!stat(file).isFile() || !(file === p.record ? readJson(file, {})?.marker === marker : read(file).includes(marker))) {
      throw new Error(`Leaving ${file} alone. It isn't an AgentTales login file.`);
    }
  }
  const record = readJson(p.record, null);
  if (record && record.files?.[0] !== p.entry) {
    throw new Error(`Use the original startup location at ${record.files?.[0]} before changing this installation.`);
  }
  for (const file of [p.log, p.old, p.state]) {
    if (stat(file)?.isSymbolicLink()) throw new Error(`Leaving the link ${file} alone.`);
  }
  if (present.includes(p.entry)) {
    // A custom AGENTTALES_HOME can share the same account's startup folder.
    const line = system(p).text(p, programs(p)).split(/\r?\n/).find(s =>
      s.includes('ProgramArguments') || s.startsWith('ExecStart=') || s.startsWith('set "AGENTTALES_HOME='));
    if (!read(p.entry).split(/\r?\n/).includes(line)) throw new Error(`Leaving ${p.entry} alone. It points to another home.`);
  }
  if (!record && !present.length) {
    const other = [p.log, p.old, p.state].find(stat);
    if (other) throw new Error(`Leaving ${other} alone. Check it before starting at login.`);
  }
  return { record, present };
}

// Never take a deletion path from the record. Only consider parents of these specific files.
function folders(p, record) {
  const result = new Set();
  for (const file of p.files) {
    for (let d = path.dirname(file); d !== path.dirname(d); d = path.dirname(d)) {
      if (!stat(d) || record?.folders?.includes(d)) result.add(d);
      else break;
    }
  }
  return [...result].sort((a, b) => b.length - a.length);
}

function write(file, text, mode, exclusive = false) {
  const temp = `${file}.${process.pid}.new`;
  fs.mkdirSync(path.dirname(file), { mode: 0o700, recursive: true });
  fs.writeFileSync(temp, text, { mode, flag: 'wx' });
  try {
    if (exclusive) fs.linkSync(temp, file);
    else fs.renameSync(temp, file);
  }
  finally { fs.rmSync(temp, { force: true }); }
}

async function unload(p, sys, present) {
  if (p.platform !== 'linux' || present.includes(p.entry)) return sys.unload();
  // systemd may refuse disable --now before it reaches the stop if the unit is missing.
  // Recreate only the inspected installation's unit, without replacing a new file.
  const text = sys.text(p);
  say(p, `Temporarily restoring ${p.entry} to stop the service.\n${text}`);
  write(p.entry, text, 0o600, true);
  try {
    sys.reload();
    await sys.unload();
  } finally {
    if (stat(p.entry)?.isFile() && read(p.entry) === text) remove(p, [p.entry], []);
  }
}

function remove(p, files, dirs) {
  for (const f of files) {
    if (!stat(f)) continue;
    fs.unlinkSync(f);
    say(p, 'Removed ' + f);
  }
  for (const d of dirs) {
    try { fs.rmdirSync(d); say(p, 'Removed ' + d); }
    catch (e) { if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(e.code)) throw e; }
  }
}

function contents(p, sys, record) {
  const files = new Map([[p.entry, sys.text(p, record)]]);
  if (p.script) files.set(p.script, startScript(p, record));
  return files;
}

export async function on(p, v = {}) {
  const sys = system(p);
  if (p.uid === 0) throw new Error('Run it as yourself, without sudo.');
  const port = v.port === undefined ? undefined : Number(v.port);
  if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) throw new Error('--port needs a number from 1 to 65535.');
  const prog = programs(p);
  if (/[\\/]_npx[\\/]/i.test(prog.app)) throw new Error('This npx copy will disappear. Install AgentTales and run "agenttales login on" again.');
  for (const value of [...p.files, ...Object.values(p.variables), prog.node, prog.app, ...prog.paths]) {
    if (/[\x00-\x1f\x7f]/.test(value)) throw new Error('Remove control characters from the login paths first.');
    if (p.platform === 'win32' && value.includes('"')) throw new Error('Windows paths cannot contain double quotes.');
  }
  const { record: previous, present } = inspect(p);
  const record = { marker, version: version(), label: p.label, port, readOnly: !!v['read-only'],
    ...prog, variables: p.variables, paths: p.platform === 'win32' ? [] : prog.paths, files: p.files, folders: folders(p, previous) };
  const files = contents(p, sys, record);
  files.set(p.record, JSON.stringify(record, null, 2) + '\n');
  for (const [file, text] of files) say(p, `Will write ${file}\n${text}`);
  say(p, `The keeper will write ${p.state}, ${p.log} and ${p.old}.`);
  if (present.length) say(p, 'Stop the previous login item first.');
  say(p, sys.plan);
  if (v['dry-run']) return;

  const backup = new Map(present.map(file => [file, read(file)]));
  sys.ready?.();
  if (present.includes(p.entry) || previous) await unload(p, sys, present);
  else if (sys.loaded?.()) throw new Error(`Another service already uses ${p.label}. Leaving it alone.`);
  const written = [];
  let loading = false;
  try {
    fs.rmSync(p.state, { force: true });
    for (const [file, text] of files) {
      write(file, text, file === p.script ? 0o700 : 0o600);
      written.push(file);
    }
    loading = true;
    await sys.load();
  } catch (e) {
    try {
      if (loading) await sys.unload();
      if (!previous) remove(p, [...written, p.state, p.log, p.old], record.folders);
      else {
        remove(p, written.filter(file => !backup.has(file)), []);
        for (const [file, text] of backup) write(file, text, file === p.script ? 0o700 : 0o600);
      }
      if (previous && backup.has(p.entry)) await sys.load();
      else sys.reload?.();
    } catch (undo) { e.message += ` Cleanup failed. ${undo.message}`; }
    throw e;
  }
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    const s = readJson(p.state, {});
    if (s.state === 'gave-up') throw new Error(`Gave up. ${s.why} See ${p.log}`);
    if (['running', 'waiting'].includes(s.state) && await (p.answers || answers)(s.port)) {
      say(p, `${s.state === 'waiting' ? 'Waiting because AgentTales already runs' : 'AgentTales is'} at http://localhost:${s.port}`);
      return;
    }
    await (p.sleep || sleep)(250);
  }
  say(p, `AgentTales hasn't answered yet. Run "agenttales login status" or see ${p.log}`);
}

export async function off(p) {
  const sys = system(p);
  const { record, present } = inspect(p);
  if (!present.length) { say(p, 'Start at login is already off.'); return; }
  const dirs = folders(p, record);
  sys.ready?.();
  if (present.includes(p.entry) || record) await unload(p, sys, present);
  if (record && p.platform === 'win32') say(p, 'Removed ' + p.record);
  remove(p, [...present, p.state, p.log, p.old], dirs);
  sys.reload?.();
  say(p, 'Start at login is off.');
}

const repair = 'Run "agenttales login on" again.';

export async function look(p) {
  const sys = system(p), record = readJson(p.record, null);
  const problems = [];
  const note = (ok, say) => problems.push({ ok, say });
  const result = { on: !!record, state: 'off', url: null, label: p.label, files: p.files, log: p.log, problems };
  if (!record) {
    if (stat(p.entry) || (p.script && stat(p.script))) note(false, `Found login files without ${p.record}. ${repair}`);
    return result;
  }

  const s = readJson(p.state, {}), port = s.port ?? record.port;
  const url = port ? `http://localhost:${port}` : null;
  let state = s.state || 'stopped';
  if (['running', 'waiting'].includes(state) && !await (p.answers || answers)(port)) state = 'stopped';
  switch (state) {
    case 'running': note(true, `AgentTales starts at login and is running at ${url}.`); break;
    case 'waiting': note(true, `Waiting because AgentTales already runs at ${url}.`); break;
    case 'starting': note(true, `AgentTales is starting. ${s.why || ''}`.trim()); break;
    case 'gave-up': note(false, `AgentTales gave up. ${s.why} See ${p.log}. ${repair}`); break;
    default: note(false, `Start at login is on but the page isn't answering. ${repair}`);
  }

  const here = programs(p), win = p.platform === 'win32';
  const dirs = win ? here.paths : record.paths;
  const find = name => dirs.map(d => p.pathType.join(d, name)).find(executable);
  function moved(name, from, to) {
    const next = to ? `It can use ${to}.` : "It won't start at the next login.";
    note(!!to, `${name} moved from ${from}. ${next} ${repair}`);
  }
  if (!executable(record.node)) {
    const running = ['running', 'waiting'].includes(state) && s.node && executable(s.node);
    moved('Node', record.node, running ? s.node : find(win ? 'node.exe' : 'node'));
  }
  if (!fs.existsSync(record.app)) moved('AgentTales', record.app, find(win ? 'agenttales.cmd' : 'agenttales'));
  else if (here.app !== record.app) note(true, `Login uses ${record.app}. This copy is ${here.app}. ${repair}`);

  for (const [file, text] of contents({ ...p, variables: record.variables }, sys, record)) {
    if (!stat(file)?.isFile() || read(file) !== text) note(false, `Missing or changed login file at ${file}. ${repair}`);
  }
  if (sys.loaded && !sys.loaded(state)) note(false, `AgentTales isn't loaded. ${repair}` +
    (p.platform === 'darwin' ? ' Check System Settings, General, Login Items.' : ''));
  return { ...result, state, url };
}

export async function check(p) {
  return fs.existsSync(p.record) ? (await look(p)).problems : [];
}

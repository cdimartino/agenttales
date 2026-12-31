import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { boards } from '../boards/index.js';
import { configFile, DEFAULT_PORT, home } from '../config.js';
import { looked, me, settings, short } from '../first-run.js';
import { Watch } from '../watch.js';
import { commands, out, version } from '../cli.js';

export const order = 60;
export const help = '  agenttales doctor [--report]  check this installation or print a report without names or paths';
export const options = { report: { type: 'boolean' } };

function writable() {
  let dir = home();
  while (!fs.existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  try { fs.accessSync(dir, fs.constants.W_OK); return fs.statSync(dir).isDirectory(); }
  catch { return false; }
}

async function portState(port) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) return 'invalid';
  const server = net.createServer(socket => socket.destroy());
  const result = await new Promise(resolve => {
    server.once('error', e => resolve(e.code === 'EADDRINUSE' ? 'busy' : 'unavailable'));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve('free')));
  });
  if (result !== 'busy') return result;
  try {
    const r = await fetch('http://127.0.0.1:' + port + '/api/projects', { redirect: 'error', signal: AbortSignal.timeout(1500) });
    if (r.ok && Array.isArray((await r.json()).projects)) return 'running AgentTales';
  } catch { /* Another service need not speak HTTP. */ }
  return 'in use by something else';
}

const kinds = [
  [/needs a state:/, 'invalid card state'],
  [/Check the JSON/, 'invalid JSON'],
  [/damaged/, 'damaged database'],
  [/busy/, 'busy database'],
  [/took too long/, 'timeout'],
  [/can’t be found|gone/, 'missing file'],
  [/can’t be read|can open/, 'unreadable file'],
];
function kind(message) {
  return kinds.find(([pattern]) => pattern.test(message))?.[1] ||
    'a problem this report leaves out. Describe it in your own words';
}

// This output is assembled separately. No project, error or extension text belongs here.
function report(w, state, port, checks) {
  const known = ['kangentic', 'backlog', 'file', 'beads', 'taskmaster', 'github'];
  out(`AgentTales ${version()}, Node ${process.versions.node}, ${process.platform} ${os.release().match(/^[.0-9]+/)?.[0] || ''}`);
  out(`Settings ${state}, port ${port}`);
  for (const board of boards) {
    const label = known.includes(board.id) ? board.id : 'a board of your own';
    const counts = { shown: 0, hidden: 0, missing: 0, broken: 0, done: 0, doing: 0, todo: 0, planned: 0 };
    for (const s of w.state.values()) if (s.project.board === board) {
      counts.shown++;
      if (s.problem) counts.broken++;
      for (const card of s.board?.cards || []) counts[card.state]++;
    }
    for (const x of w.left) if (x.source.board === board) counts[x.why === 'hidden' ? 'hidden' : 'missing']++;
    out(label + ': ' + Object.entries(counts).map(([k, n]) => k + ' ' + n).join(', '));
  }
  out('Missing folders: ' + w.left.filter(x => !x.source.board).length);
  for (const x of [...w.problems, ...w.state.values()]) if (x.problem) out('Problem: ' + kind(x.problem) + (x.code ? ' (' + x.code + ')' : ''));
  for (const rows of checks) out('Command: ' + (rows.every(r => r.ok) ? 'fine' : 'problem'));
  process.stderr.write('Read it before you paste it.\n');
  return 0;
}

export async function run(v = {}) {
  let c, state = fs.existsSync(configFile()) ? 'fine' : 'none';
  try { c = settings(); }
  catch {
    state = 'damaged';
    c = { folders: [], boards: {}, projects: {}, port: DEFAULT_PORT };
  }
  const w = new Watch();
  await w.find(c);
  for (const s of w.state.values()) w.read(s);
  const port = v.port === undefined ? c.port : Number(v.port);
  const usage = await portState(port);
  const checks = [];
  for (const command of (await commands()).values()) if (command.check) {
    try { checks.push(await command.check()); }
    catch { checks.push([{ ok: false, say: 'A command could not complete its check' }]); }
  }
  if (v.report) return report(w, state, usage, checks);

  let bad = false;
  function line(level, text, next) {
    if (level === 'Problem') bad = true;
    out(level + ': ' + text.replace(/[\r\n]+/g, ' '));
    if (next) out('  Next: ' + next);
  }
  const cmd = me(), info = looked(c);
  line('OK', `AgentTales ${version()}, Node ${process.versions.node}, ${process.platform}`);
  line(state === 'damaged' ? 'Problem' : 'OK', 'Settings ' + short(configFile()) + ' (' + state + ')',
    state === 'damaged' && 'Repair config.json or move it aside, then run ' + cmd + ' doctor again.');
  if (writable()) line('OK', 'Can save settings in ' + short(home()));
  else line('Problem', 'Cannot save settings', 'Check write access to ' + short(home()));
  if (spawnSync('git', ['--version'], { timeout: 2500, windowsHide: true }).status === 0) line('OK', 'Git is available');
  else line('Note', 'Git is unavailable', 'Install Git to look for pictures in commits.');
  const busy = !['free', 'running AgentTales'].includes(usage);
  line(busy ? 'Problem' : 'OK', 'Port ' + port + ' is ' + usage, busy && 'Choose a free port with ' + cmd + ' --port 0');
  for (const b of info.tools) {
    const places = b.places.length ? b.places : info.folders;
    const where = places.map(p => p.where + (p.there ? '' : ' (not found)')).join(', ') || 'no added folders';
    const found = [...w.state.values()].some(s => s.project.board.name === b.name) || w.left.some(x => x.board === b.name);
    line(found ? 'OK' : 'Note', b.name + ' — ' + where, !found && b.start);
  }
  for (const p of w.problems) line('Problem', p.board + ' — ' + p.problem, 'Check the tool, then run ' + cmd + ' doctor again.');
  for (const s of w.state.values()) {
    const label = s.project.name + ' (' + s.project.board.name + ')';
    line(s.problem ? 'Problem' : 'OK', label + (s.problem ? '. ' + s.problem : ''),
      s.problem && 'Check the board in ' + s.project.board.name + ', then run ' + cmd + ' doctor again.');
  }
  for (const x of w.left) line('Note', x.name + (x.where ? ' (' + x.where + ')' : '') + '. ' + x.reason,
    x.fix + (x.command ? ' ' + cmd + ' ' + x.command : ''));
  if (!w.state.size) line('Note', 'No boards to show', 'Try ' + cmd + ' demo');
  // Existing command checks supply ready-to-print instructions in say.
  for (const rows of checks) for (const { ok, say } of rows) line(ok ? 'OK' : 'Problem', say);
  out('Boards it can read: ' + boards.map(b => b.name).join(', '));
  return bad ? 1 : 0;
}

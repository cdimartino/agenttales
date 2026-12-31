import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { ROOT } from '../src/cli.js';
import { readJson, writeJson } from '../src/config.js';
import { places, programs } from '../src/login/places.js';
import { startScript, plist, unit, cmd, marker } from '../src/login/files.js';
import { answers, keep, launch, logger } from '../src/login/keeper.js';
import { on, off, look, check } from '../src/login/index.js';
import { cli, room } from './help.js';

const odd = "odd it's \"q\" & <é ü 日本> $HOME 100% `x` \\b";
const windows = process.platform === 'win32';
const unixOnly = { skip: windows && 'Needs /bin/sh and POSIX paths' };
const read = file => fs.readFileSync(file, 'utf8');

function setup(t, platform = process.platform) {
  const dir = room(t);
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, APPDATA: dir, XDG_CONFIG_HOME: dir,
    AGENTTALES_LOGIN_LABEL: 'trial', PATH: path.dirname(process.execPath) };
  return places({ platform, homedir: dir, env, uid: 501, run() { assert.fail('Unexpected system command'); } });
}

test('stable Node link wins over temporary links and the versioned executable', unixOnly, t => {
  const p = setup(t), dirs = ['_npx/bin', 'fnm_multishells/2', 'temp', odd].map(x => path.join(p.homedir, x));
  for (const d of dirs) {
    fs.mkdirSync(d, { recursive: true });
    fs.symlinkSync(process.execPath, path.join(d, 'node'));
  }
  const { node, paths } = programs({ ...p, tmpdir: dirs[2], env: { ...p.env, PATH: dirs.join(':') } });
  assert.equal(node, path.join(dirs[3], 'node'));
  assert.equal(paths[0], dirs[3]);
  assert.ok(!dirs.slice(0, 3).some(d => paths.includes(d)));
});

test('sh passes literal paths, environment and arguments to Node', unixOnly, t => {
  const p = setup(t), home = path.join(p.homedir, odd);
  fs.mkdirSync(home);
  const node = path.join(home, 'node'), script = path.join(home, 'AgentTales');
  fs.writeFileSync(node, `#!/bin/sh
printf '%s\\n' "$AGENTTALES_HOME" "$AGENTTALES_LOGIN_LABEL" "$KANGENTIC_DATA_DIR" "$XDG_CONFIG_HOME" "$@"
`, { mode: 0o700 });
  const app = path.join(home, 'app');
  fs.writeFileSync(script, startScript({ ...p, home, log: path.join(home, 'log') }, { node, app, paths: [home] }));
  assert.equal(execFileSync('/bin/sh', [script], { encoding: 'utf8', env: {} }),
    [home, 'trial', p.env.KANGENTIC_DATA_DIR, p.env.XDG_CONFIG_HOME, app, 'login', 'run', ''].join('\n'));
});

test('macOS reads the exact script name', { skip: process.platform !== 'darwin' && 'Needs plutil' }, () => {
  const script = '/tmp/' + odd;
  const input = plist({ label: 'trial', script });
  assert.deepEqual(JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', '-'], { input })), {
    Label: 'trial', ProgramArguments: [script], RunAtLoad: true, ProcessType: 'Background',
  });
});

test('systemd sees one literal path with no expansion', () => {
  const script = '/tmp/' + odd;
  const text = unit({ script });
  assert.ok(text.includes(marker));
  const arg = /^ExecStart=\/bin\/sh "((?:[^"\\%$]|\\["\\]|%%|\$\$)*)"$/m.exec(text);
  assert.ok(arg, text);
  assert.equal(arg[1].replace(/\\(.)|%(%)|\$(\$)/g, (_, a, b, c) => a || b || c), script);
  assert.match(text, /Type=simple\n.*\nRestart=no\n\n\[Install\]\nWantedBy=default.target\n$/);
});

test('Windows switches to UTF-8 before paths and preserves percent and exclamation marks', () => {
  const home = "C:\\O'Brien & 日本! %HOME%";
  const p = places({ platform: 'win32', homedir: home, env: { APPDATA: home, AGENTTALES_HOME: home } });
  assert.equal(p.entry, home + '\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\AgentTales.cmd');
  const node = home + '\\node.exe', app = home + '\\app.js';
  const text = cmd(p, { node, app });
  assert.ok(text.startsWith('@echo off\r\nchcp 65001 >nul\r\nsetlocal DisableDelayedExpansion\r\n'));
  assert.ok(!/[\r\n]/.test(text.replaceAll('\r\n', '')));
  const vars = Object.fromEntries([...text.matchAll(/^set "(\w+)=((?:[^"%]|%%)*)"$/gm)]
    .map(([, k, v]) => [k, v.replaceAll('%%', '%')]));
  assert.equal(vars.AGENTTALES_HOME, home);
  assert.equal(vars.node, node);
  assert.equal(vars.app, app);
  assert.match(text, /"%node%" "%app%" login start/);
  assert.match(text, /call agenttales.cmd login start/);
});

function clock() {
  const states = [], lines = [], delays = [];
  let time = 0, count = 0;
  return { states, lines, delays, now: () => time, port: () => 12345, on: () => true,
    sleep(ms) { delays.push(ms); time += ms; assert.ok(delays.length < 30); },
    say: line => lines.push(line), save: s => states.push(s), answers: () => false,
    start() {
      assert.ok(++count < 20);
      return { pid: count, ended: true, done: Promise.resolve('exit 0'), last: 'blocked' };
    },
  };
}

test('even a quiet exit retries four times and gives up with the page’s last line', async () => {
  const c = clock();
  await keep(c);
  assert.deepEqual(c.delays, [1000, 5000, 15000, 60000]);
  assert.equal(c.states.at(-1).state, 'gave-up');
  assert.match(c.states.at(-1).why, /blocked/);
  assert.equal(c.states.at(-1).failures, 5);
});

test('forgets crashes more than ten minutes ago', async () => {
  const c = clock();
  await keep({ ...c, on: () => c.delays.length < 6, sleep: () => c.sleep(720000) });
  assert.equal(c.delays.length, 6);
  assert.ok(c.states.every(s => s.failures <= 1));
});

test('waits without counting another page as a crash, then takes over', async () => {
  const c = clock();
  let probes = 0;
  await keep({ ...c, answers: () => [true, true, false, true, false][probes++] });
  assert.deepEqual(c.delays.slice(0, 3), [30000, 30000, 30000]);
  assert.equal(c.states.filter(s => s.state === 'waiting').length, 2);
  assert.equal(c.states.at(-1).page, null);
  assert.equal(c.states.filter(s => s.state === 'starting' && s.page).length, 6);
});

test('losing the record stops the page without writing again', async () => {
  const c = clock();
  let on = true, stopped = false;
  await keep({ ...c, on: () => on, start() {
    on = false;
    return { pid: 1, stop() { stopped = true; }, done: Promise.resolve('exit') };
  } });
  assert.ok(stopped);
  assert.deepEqual([...c.states, ...c.lines], []);
});

test('a real child ignoring TERM is gone within five seconds of stop', async t => {
  const p = setup(t);
  const child = launch(['-e', "process.on('SIGTERM', () => {}); setInterval(() => {}, 500); console.log('ready')"], p.homedir, () => {});
  t.after(() => child.stop());
  for (let i = 0; child.last !== 'ready' && i < 300; i++) await sleep(50);
  assert.equal(child.last, 'ready');
  const start = Date.now();
  child.stop();
  await child.done;
  assert.ok(Date.now() - start < 5000);
  assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
});

test('bounded private logs even when the page is noisy', t => {
  const p = setup(t);
  writeJson(p.record, {});
  const log = logger(p);
  for (let i = 0; i < 320; i++) log('語'.repeat(3000));
  assert.deepEqual(fs.readdirSync(p.dir).sort(), ['log.old.txt', 'log.txt', 'login.json']);
  for (const file of [p.log, p.old]) {
    const stat = fs.statSync(file);
    assert.ok(stat.size <= 256 * 1024);
    assert.ok(read(file).includes(marker));
    assert.ok(read(file).split('\n').every(s => s.length < 2040));
    if (!windows) assert.equal(stat.mode & 0o777, 0o600);
  }
  fs.unlinkSync(p.record);
  const before = read(p.log);
  log('late');
  assert.equal(read(p.log), before);
});

function standIn(t, system = 'darwin') {
  // Native scratch paths even when testing a different system's commands.
  const p = setup(t);
  p.platform = system;
  p.entry = path.join(p.homedir, 'startup', 'trial.' + ({ linux: 'service', darwin: 'plist', win32: 'cmd' })[system]);
  p.script = system === 'win32' ? null : path.join(p.dir, 'AgentTales');
  p.files = [p.entry, p.script, p.record].filter(Boolean);
  p.calls = [];
  p.lines = [];
  p.out = line => p.lines.push(line);
  p.sleep = async () => {};
  p.answers = async () => true;
  let loaded = false, stopping = 0;
  p.run = (name, args) => {
    const action = args[name === 'systemctl' ? 1 : 0];
    p.calls.push([name, ...args].join(' '));
    if (p.fail === action) return { code: 5, out: 'denied here' };
    if (action === 'print') {
      if (stopping) {
        assert.ok(fs.existsSync(p.entry));
        if (!--stopping) loaded = false;
      }
      return { code: loaded ? 0 : 113, out: '' };
    }
    if (action === 'disable') loaded = false;
    if (action === 'is-enabled' || action === 'is-active') return { code: loaded ? 0 : 1 };
    if (action === 'bootout' && !loaded) return { code: 3 };
    if (action === 'bootout') stopping = 4;
    if (['bootstrap', 'enable'].includes(action)) {
      assert.ok(!stopping);
      loaded = true;
      p.start();
    }
    return { code: 0, out: '' };
  };
  p.start = () => {
    assert.ok(fs.existsSync(p.record));
    writeJson(p.state, { state: 'running', port: 12345 });
  };
  return p;
}

const tree = p => fs.readdirSync(p.homedir, { recursive: true }).sort();
for (const system of ['darwin', 'linux', 'win32']) {
  test(system + ' previews every byte, installs twice and restores the original tree', async t => {
    const p = standIn(t, system);
    const args = { port: '12345', 'read-only': true };
    await on(p, { ...args, 'dry-run': true });
    assert.deepEqual(p.calls, []);
    assert.deepEqual(tree(p), []);
    const preview = p.lines.join('\n');
    p.lines.length = 0;
    await on(p, args);
    for (const f of p.files) {
      for (const text of [preview, p.lines.join('\n')]) {
        assert.ok(text.includes(f));
        assert.ok(text.includes(read(f)));
      }
    }
    const record = readJson(p.record);
    assert.equal(record.port, 12345);
    assert.equal(record.readOnly, true);
    if (p.script && !windows) assert.equal(fs.statSync(p.script).mode & 0o777, 0o700);
    await on(p, args);
    for (const file of [p.old, p.log]) fs.writeFileSync(file, 'page output');
    await off(p);
    await off(p);
    assert.deepEqual(tree(p), []);
    if (system === 'darwin') assert.ok(p.calls.filter(c => c.startsWith('launchctl print ')).length >= 8);
    if (system === 'linux') assert.deepEqual(p.calls.slice(-3), ['systemctl --user show-environment',
      'systemctl --user disable --now trial.service', 'systemctl --user daemon-reload']);
    fs.mkdirSync(p.dir, { recursive: true });
    fs.writeFileSync(path.join(p.dir, 'mine'), 'keep');
    const before = tree(p);
    await on(p, args);
    await off(p);
    assert.deepEqual(tree(p), before);
  });
}

test('off still unloads a marked entry after the home is deleted', async t => {
  const p = standIn(t);
  await on(p);
  fs.rmSync(p.home, { recursive: true });
  await off(p);
  assert.ok(p.calls.includes('launchctl bootout gui/501/trial'));
  assert.ok(!fs.existsSync(p.entry));
});

test('strangers, including links to marked files, survive on and off', async t => {
  const p = standIn(t);
  for (const file of [p.entry, p.script]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'mine');
    for (const action of [on, off]) await assert.rejects(action(p), /leave|alone|replace/i);
    assert.equal(read(file), 'mine');
    fs.unlinkSync(file);
    if (!windows) {
      const target = file + '.target';
      fs.writeFileSync(target, marker);
      fs.symlinkSync(target, file);
      for (const action of [on, off]) await assert.rejects(action(p), /leave|alone|replace/i);
      assert.ok(fs.lstatSync(file).isSymbolicLink());
      fs.unlinkSync(file);
    }
  }
  assert.deepEqual(p.calls, []);
});

test('failed load rolls back, unavailable systemd writes nothing', async t => {
  for (const fail of ['bootstrap', 'enable', 'show-environment']) {
    const p = standIn(t, fail === 'bootstrap' ? 'darwin' : 'linux');
    p.fail = fail;
    await assert.rejects(on(p), /denied here/);
    assert.deepEqual(tree(p), []);
  }
});

test('refuse unsafe installations before writing or loading anything', async t => {
  const p = standIn(t);
  await assert.rejects(on({ ...p, uid: 0 }), /sudo/);
  await assert.rejects(on(p, { port: '0' }), /port/);
  await assert.rejects(on({ ...p, root: '/cache/_npx/123' }), /install/i);
  await assert.rejects(on({ ...p, root: '/line\nbreak' }), /control/);
  assert.throws(() => places({ env: { AGENTTALES_LOGIN_LABEL: '../bad' } }), /label/);
  assert.deepEqual(tree(p), []);
  assert.deepEqual(p.calls, []);
});

test('login command previews, explains missing settings, and leaves scratch home alone', t => {
  const p = setup(t);
  const run = (...args) => cli(['login', ...args], { env: p.env });
  if (process.getuid?.() === 0) return assert.match(run('on', '--dry-run').out, /sudo/);
  assert.match(run('on', '--dry-run').out, /Written by/);
  assert.match(run('run').out, /login on/);
  assert.equal(run('off').code, 0);
  assert.match(run('on', '--port', '0').out, /port/);
  assert.deepEqual(tree(p), []);
});

test('a different home cannot silently take over a marked login item', async t => {
  const p = standIn(t);
  await on(p);
  const q = standIn(t);
  q.entry = p.entry;
  q.files[0] = p.entry;
  for (const action of [on, off]) await assert.rejects(action(q), /another home/);
  assert.ok(fs.existsSync(p.entry));
  await off(p);
});

test('status is stable for the menu bar and doctor is silent when off', async t => {
  const p = standIn(t);
  assert.deepEqual(await check(p), []);
  const initial = await look(p);
  assert.equal(initial.on, false);
  assert.deepEqual(initial.files, p.files);
  await on(p);
  const s = await look(p);
  assert.deepEqual(s, { on: true, state: 'running', label: 'trial', files: p.files, url: 'http://localhost:12345',
    log: p.log, problems: [{ ok: true, say: 'AgentTales starts at login and is running at http://localhost:12345.' }] });
  p.answers = async () => false;
  assert.notEqual((await look(p)).state, 'running');
  assert.ok((await check(p)).some(line => !line.ok));
  await off(p);
});

test('status --json reports off and doctor does not mention login in a clean home', t => {
  const p = setup(t);
  const r = cli(['login', 'status', '--json'], { env: p.env });
  assert.equal(r.code, 0, r.out);
  assert.equal(JSON.parse(r.out).on, false);
  assert.doesNotMatch(cli(['doctor'], { env: p.env }).out, /login on|starts at login/);
});

test('doctor explains edited files, disabled service and last failure', async t => {
  const p = standIn(t);
  await on(p);
  fs.appendFileSync(p.entry, '\n<!-- edit -->');
  fs.unlinkSync(p.script);
  p.run = () => ({ code: 113 });
  writeJson(p.state, { state: 'gave-up', port: 12345, why: 'port busy' });
  const bad = (await check(p)).filter(s => !s.ok).map(s => s.say).join('\n');
  for (const text of [p.script, p.entry, 'login on', 'port busy', p.log, 'loaded']) assert.ok(bad.includes(text), bad);
});

test('doctor distinguishes a working fallback from losing both executables', async t => {
  const p = standIn(t);
  p.root = path.join(p.homedir, 'old');
  const bin = path.join(p.root, 'bin');
  fs.mkdirSync(bin, { recursive: true });
  const node = path.join(bin, windows ? 'node.exe' : 'node');
  const app = path.join(bin, 'agenttales.js');
  fs.writeFileSync(app, '');
  await on(p);
  const record = { ...readJson(p.record), node, paths: [bin] };
  writeJson(p.record, record);
  p.root = ROOT;
  assert.ok((await check(p)).some(s => s.ok && s.say.includes(app) && s.say.includes(ROOT)));
  fs.unlinkSync(app);
  for (const f of [node, app]) assert.ok((await check(p)).some(s => !s.ok && s.say.includes(f)));
  const moved = path.join(bin, p.platform === 'win32' ? 'agenttales.cmd' : 'agenttales');
  fs.writeFileSync(moved, '', { mode: 0o700 });
  writeJson(p.state, { state: 'running', port: 12345, node: process.execPath });
  const lines = await check(p);
  for (const [from, to] of [[node, process.execPath], [app, moved]]) {
    assert.ok(lines.some(s => s.ok && s.say.includes(from) && s.say.includes(to) && s.say.includes('login on')));
  }
});

const trial = process.platform === 'darwin' && process.env.AGENTTALES_TRY_LOGIN === '1';
test('real launchd login, restart, fallback, failure limit, repair and removal', {
  skip: !trial && 'Only on a Mac with AGENTTALES_TRY_LOGIN=1',
}, async t => {
  const label = 'dev.agenttales.trial', domain = 'gui/' + process.getuid(), target = domain + '/' + label;
  const scratch = path.join(ROOT, 'build/scratch');
  fs.mkdirSync(scratch, { recursive: true });
  // Node refuses a backslash in the ESM entry path. Keep it in the home and script paths.
  const dir = fs.mkdtempSync(path.join(scratch, odd.replace('\\b', '') + '-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let copy = path.join(dir, 'copy');
  for (const item of ['src', 'bin', 'web', 'package.json']) {
    fs.cpSync(path.join(ROOT, item), path.join(copy, item), { recursive: true });
  }
  const node = path.join(dir, 'node');
  fs.symlinkSync(process.execPath, node);
  const env = { ...process.env, PATH: dir + ':/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin',
    AGENTTALES_LOGIN_LABEL: label, AGENTTALES_HOME: path.join(dir, odd), KANGENTIC_DATA_DIR: path.join(dir, 'none') };
  const p = places({ env });
  const board = path.join(dir, 'board');
  writeJson(path.join(board, 'agenttales.json'), { name: 'Sand Castles', cards: [] });
  writeJson(path.join(p.home, 'config.json'), { folders: [board] });
  const state = () => readJson(p.state, {});
  function command(args, expected = 0) {
    const r = spawnSync(process.execPath, [path.join(copy, 'bin/agenttales.js'), ...args], { env, encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, expected, r.stderr || r.stdout);
    return r.stdout;
  }
  const ctl = (...args) => spawnSync('/bin/launchctl', args, { encoding: 'utf8' });
  function launchctl(...args) {
    const r = ctl(...args);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  }
  function snapshot() {
    const folder = path.dirname(p.entry);
    const entries = fs.readdirSync(folder).map(f => {
      const s = fs.lstatSync(path.join(folder, f));
      return f + ' ' + s.size + ' ' + s.mtimeMs;
    });
    const labels = launchctl('list').trim().split('\n').map(l => l.split('\t').at(-1));
    const disabled = launchctl('print-disabled', domain).trim().split('\n');
    return { entries, labels, disabled };
  }
  async function until(what, test, timeout = 180000) {
    const end = Date.now() + timeout;
    do {
      if (await test()) return;
      await sleep(250);
    } while (Date.now() < end);
    assert.fail(what + ' timed out. ' + JSON.stringify(state()));
  }
  const blocker = http.createServer((req, res) => res.end('busy'));
  async function bind(port) {
    blocker.listen(port, '127.0.0.1');
    await once(blocker, 'listening');
    return blocker.address().port;
  }
  async function close() {
    blocker.closeAllConnections();
    await new Promise(done => blocker.close(done));
  }
  const port = await bind(0);
  await close();
  assert.ok(![4747, 4750, 4751, 4870, 4879, 8844].includes(port));
  const install = ['login', 'on', '--port', String(port), '--read-only'];
  assert.ok(command([...install, '--dry-run']).includes(JSON.stringify(node)));
  const before = snapshot();
  assert.ok(!before.labels.includes(label) && !before.disabled.some(s => s.includes(label)));
  assert.equal(ctl('print', target).status, 113);
  assert.equal(fs.lstatSync(p.entry, { throwIfNoEntry: false }), undefined);
  try {
    command(install);
    const ready = () => state().state === 'running' && answers(port);
    await until('First page', ready);
    assert.equal(readJson(p.record).node, node);
    const first = state();
    const ps = fields => execFileSync('/bin/ps', ['-o', fields, '-p', String(first.pid)], { encoding: 'utf8' }).trim();
    t.diagnostic('Idle keeper RSS (KiB), CPU time before and after 60 s: ' + ps('rss=,time='));
    await sleep(60000);
    t.diagnostic(ps('rss=,time='));
    assert.equal(state().pid, first.pid);
    assert.equal(state().page, first.page);
    assert.equal(Number(execFileSync('/bin/ps', ['-o', 'ppid=', '-p', String(first.page)])), first.pid);
    process.kill(first.page, 'SIGKILL');
    await until('New page after SIGKILL', () => state().page !== first.page && ready());
    assert.equal(state().failures, 1);
    fs.unlinkSync(node);
    launchctl('kickstart', '-k', target);
    await until('Fallback Node', () => state().pid !== first.pid && ready());
    assert.match(command(['doctor']), /OK: Node moved.*login on/);
    t.diagnostic('Page restarted after SIGKILL and the keeper started with a fallback Node.');

    launchctl('kill', 'SIGTERM', target);
    await until('Port released', async () => state().state === 'stopped' && !await answers(port));
    await bind(port);
    const start = Date.now();
    launchctl('kickstart', '-k', target);
    await until('Retry limit', () => state().state === 'gave-up', 540000);
    const elapsed = Date.now() - start;
    assert.ok(elapsed >= 81000);
    assert.equal(state().failures, 5);
    await until('Keeper exit', () => !launchctl('list').split('\n').some(s => s.endsWith('\t' + label) && /^\d/.test(s)));
    assert.match(command(['login', 'status'], 1), /gave up.*using port/i);
    t.diagnostic(`Five failed starts in ${elapsed} ms. Keeper stopped.`);
    await close();
    fs.renameSync(copy, copy + ' moved');
    copy += ' moved';
    assert.match(command(['doctor'], 1), /AgentTales moved/);
    command(install);
    await until('Repaired page', ready);
    assert.ok(command(['doctor']).includes('starts at login and is running'));
    command(['login', 'off']);
    assert.ok(!fs.existsSync(p.dir));
    assert.ok(!await answers(port));
    assert.equal(ctl('print', target).status, 113);
    assert.ok(!fs.existsSync(p.entry));
  } finally {
    if (blocker.listening) await close();
    if (ctl('print', target).status === 0) {
      ctl('bootout', target);
      await until('Trial cleanup', () => ctl('print', target).status === 113);
    }
    if (fs.existsSync(p.entry) && read(p.entry) === plist(p)) fs.unlinkSync(p.entry);
    const after = snapshot();
    for (const key of Object.keys(before)) {
      const changes = [...before[key].filter(s => !after[key].includes(s)), ...after[key].filter(s => !before[key].includes(s))];
      assert.ok(!changes.some(s => s.includes(label)));
      t.diagnostic(`${key}: no trial changes, ${changes.length} unrelated differences.`);
    }
  }
});

test('reinstall refuses a symlink in the log slot before the shell can follow it', unixOnly, async t => {
  const p = standIn(t);
  await on(p);
  const target = path.join(p.home, 'keep');
  fs.writeFileSync(target, 'mine');
  fs.symlinkSync(target, p.log);
  await assert.rejects(on(p), /alone/);
  assert.equal(read(target), 'mine');
  fs.unlinkSync(p.log);
  await off(p);
});

test('a changed config directory cannot strand the original service on removal', async t => {
  const p = standIn(t, 'linux');
  await on(p);
  const entry = path.join(p.homedir, 'new', 'trial.service');
  const q = { ...p, entry, files: [entry, p.script, p.record] };
  for (const action of [off, on]) await assert.rejects(action(q), /original/);
  assert.ok(fs.existsSync(p.entry) && fs.existsSync(p.record));
  await off(p);
});

test('a failed reinstall preserves the working files and logs', async t => {
  const p = standIn(t);
  await on(p);
  fs.writeFileSync(p.log, 'first run');
  const before = p.files.map(read);
  const run = p.run;
  let failed = false;
  p.run = (name, args) => {
    if (!failed && args[0] === 'bootstrap') {
      failed = true;
      return { code: 1, out: 'could not load' };
    }
    return run(name, args);
  };
  await assert.rejects(on(p, { port: '23456' }), /could not load/);
  assert.deepEqual(p.files.map(read), before);
  assert.equal(read(p.log), 'first run');
  assert.equal((await look(p)).state, 'running');
  await off(p);
});

test('a half-written config while waiting retries and takes over after repair', async t => {
  const p = setup(t), c = clock();
  const config = path.join(p.home, 'config.json');
  writeJson(config, { port: 12345 });
  let started = false;
  await keep({ ...c, port: () => readJson(config).port, on: () => !started,
    answers: () => c.delays.length === 0,
    sleep(ms) {
      c.sleep(ms);
      if (c.delays.length === 1) fs.writeFileSync(config, '{');
      else writeJson(config, { port: 23456 });
    },
    start(port) {
      assert.equal(port, 23456);
      started = true;
      return { ...c.start(), stop() {} };
    },
  });
  assert.ok(started);
  assert.deepEqual(c.delays, [30000, 1000]);
  assert.ok(c.lines.some(line => line.includes('config.json')));
});

test('a persistently unreadable configuration reaches the same five-failure limit', async () => {
  const c = clock();
  await keep({ ...c, port() { throw new SyntaxError('Bad settings'); } });
  assert.deepEqual(c.delays, [1000, 5000, 15000, 60000]);
  assert.equal(c.states.at(-1).state, 'gave-up');
  assert.match(c.states.at(-1).why, /Bad settings/);
});

for (const action of [on, off]) {
  test('Linux ' + action.name + ' stops the old keeper and removes its link after the unit disappears', async t => {
    const p = standIn(t, 'linux');
    const link = path.join(path.dirname(p.entry), 'default.target.wants', 'trial.service');
    const run = p.run;
    let active = false;
    p.run = (name, args) => {
      if (args[1] === 'disable') {
        if (!fs.existsSync(p.entry)) return { code: 1, out: 'Unit trial.service does not exist' };
        assert.equal(read(p.entry), unit(p));
        assert.equal(args[2], '--now');
        fs.unlinkSync(link);
        active = false;
      }
      if (args[1] === 'enable') {
        assert.ok(!active);
        fs.mkdirSync(path.dirname(link), { recursive: true });
        if (windows) fs.writeFileSync(link, p.entry, { flag: 'wx' });
        else fs.symlinkSync(p.entry, link);
        active = true;
      }
      return run(name, args);
    };
    await on(p);
    fs.unlinkSync(p.entry);
    assert.ok((await check(p)).some(s => !s.ok && s.say.includes(p.entry)));
    p.calls.length = p.lines.length = 0;
    await action(p);
    assert.deepEqual(p.calls.slice(0, 3), ['systemctl --user show-environment', 'systemctl --user daemon-reload',
      'systemctl --user disable --now trial.service']);
    assert.ok(p.lines.join('\n').includes(unit(p)));
    if (action === on) {
      assert.ok(active && fs.existsSync(link));
      assert.equal((await look(p)).state, 'running');
      await off(p);
    }
    assert.ok(!active);
    assert.equal(fs.lstatSync(link, { throwIfNoEntry: false }), undefined);
    for (const f of p.files) assert.ok(!fs.existsSync(f));
  });
}

test('Windows ignores a reused keeper PID after a terminal state', async t => {
  const p = standIn(t, 'win32');
  await on(p);
  writeJson(p.state, { state: 'gave-up', pid: process.pid });
  await on(p);
  writeJson(p.state, { state: 'stopped', pid: process.pid });
  await off(p);
  assert.deepEqual(tree(p), []);
});

test('doctor distinguishes a Linux keeper that gave up from a disabled unit', async t => {
  const p = standIn(t, 'linux');
  await on(p);
  writeJson(p.state, { state: 'gave-up', port: 12345, why: 'Port occupied' });
  p.fail = 'is-active';
  const problems = (await check(p)).filter(s => !s.ok);
  assert.equal(problems.length, 1);
  assert.match(problems[0].say, /gave up.*Port occupied/);
  p.fail = 'is-enabled';
  assert.ok((await check(p)).some(s => !s.ok && s.say.includes("isn't loaded")));
  await off(p);
});

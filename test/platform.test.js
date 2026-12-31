import assert from 'node:assert/strict';
import childProcess, { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { inspect } from 'node:util';
import { configFile, loadConfig, writeJson } from '../src/config.js';
import { keep, load, save } from '../src/shipped.js';
import { plan } from '../src/import.js';
import { Watch } from '../src/watch.js';
import { mainCheckout } from '../src/git.js';
import { dataDir } from '../src/boards/kangentic.js';
import file from '../src/boards/file.js';
import backlog, { usualFolders } from '../src/boards/backlog.js';
import { blocked, chrome } from '../tools/look.js';
import { cli, PNG, room } from './help.js';

test('Chrome checks for the Mac sandbox before asking about running apps', () => {
  const mac = { platform: 'darwin', env: {} };
  const marked = { env: { CODEX_SANDBOX: '' }, list: () => assert.fail('asked about apps') };
  assert.equal(blocked({ platform: 'darwin', ...marked }), true);
  assert.equal(blocked({ platform: 'linux', ...marked }), false);
  assert.equal(blocked({ ...mac, list: () => ({ status: 0, stdout: ' \n' }) }), true);
  assert.equal(blocked({ ...mac, list: () => ({ status: 0, stdout: 'an app' }) }), false);
  for (const code of ['ENOENT', 'ETIMEDOUT']) {
    assert.equal(blocked({ ...mac, list: () => ({ status: null, error: { code }, stdout: '' }) }), false);
  }
});

function standIn(dir) {
  const env = { ...process.env, TMPDIR: dir, CHROME: path.join(dir, 'chrome') };
  delete env.NODE_TEST_CONTEXT;
  fs.writeFileSync(env.CHROME, '#!/bin/sh\necho start >> "$TMPDIR/starts"\nsleep 0.5\nexit 1\n', { mode: 0o755 });
  return env;
}

const look = new URL('../tools/look.js', import.meta.url).href;
const site = new URL('../site/_tools/browser.js', import.meta.url).href;
const warning = 'Chrome was not started, because this command is in a sandbox that blocks apps. Ask for leave to run the same command outside the sandbox.';

test('Chrome is never started or skipped by either helper in a sandbox', t => {
  if (process.platform !== 'darwin') return t.skip('Mac sandbox');
  const dir = room(t), env = { ...standIn(dir), CODEX_SANDBOX: 'seatbelt' };
  const results = ['chrome()', 'browser(() => {}, { skip: () => console.log("skipped") })'].map(call =>
    childProcess.spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { chrome } from "${look}";
      import { browser } from "${site}";
      try { await ${call}; }
      catch (e) { console.error(e.code || e.stack); process.exitCode = 1; }
    `], { env, encoding: 'utf8' }));
  assert.equal(fs.existsSync(path.join(dir, 'starts')), false);
  for (const result of results) {
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr.trim(), warning);
  }
  // These tests used to hit a blocked local port before reaching the helper.
  const pages = childProcess.spawnSync(process.execPath, [
    '--test', '--test-reporter=tap', '--test-name-pattern=^Chrome: two tabs|^site in Chrome|^new files alone',
    'test/answers.test.js', 'site/_tools/site.test.js', 'test/parts.test.js',
  ], { cwd: path.join(import.meta.dirname, '..'), env, encoding: 'utf8' });
  assert.equal(pages.status, 1);
  assert.match(pages.stdout, /# fail 3\b/);
  assert.equal(pages.stdout.split(warning).length - 1, 3);
  assert.equal(fs.existsSync(path.join(dir, 'starts')), false);
});

function nestedRun(t, sources) {
  const dir = room(t), env = standIn(dir);
  delete env.CODEX_SANDBOX;
  const files = sources.map((source, i) => {
    const file = path.join(dir, i + '.mjs');
    fs.writeFileSync(file, `
      import { test } from 'node:test';
      import { appendFileSync } from 'node:fs';
      import { chrome, firstStart } from "${look}";
      import { browser } from "${site}";
      // Model an unrestricted host even when the outer test is sandboxed.
      Object.defineProperty(process, 'platform', { value: 'linux' });
      ${source}
    `);
    return file;
  });
  const result = childProcess.spawnSync(process.execPath,
    ['--test', '--test-concurrency=3', '--test-reporter=tap', ...files], { env, encoding: 'utf8', cwd: dir });
  const output = result.stdout + result.stderr;
  assert.equal(result.status, 1, output);
  assert.match(output, /# skipped 0\b/);
  return { output, starts: fs.readFileSync(path.join(dir, 'starts'), 'utf8') };
}

test('Chrome starts only once when it dies across parallel test files', t => {
  if (process.platform === 'win32') return t.skip('Needs a shell stand-in');
  const { output, starts } = nestedRun(t, Array(3).fill(`
    test('pipe', t => browser(() => {}, t));
    test('socket', () => chrome());
  `));
  assert.match(output, /# fail 6\b/);
  assert.equal(starts, 'start\n');
  assert.equal(output.match(/Chrome did not start earlier in this run/g)?.length, 5);
});

test('Chrome stops trying after a later start fails', t => {
  if (process.platform === 'win32') return t.skip('Needs a shell stand-in');
  const { output, starts } = nestedRun(t, [`
    for (const name of ['first', 'second', 'third']) test(name, () => firstStart(() => {
      appendFileSync('starts', name + '\\n');
      if (name === 'second') throw Error('lost connection');
    }));
  `]);
  assert.equal(starts, 'first\nsecond\n');
  assert.match(output, /# pass 1\b/);
  assert.match(output, /# fail 2\b/);
  assert.match(output, /Chrome did not start earlier in this run, so it was not tried again\. lost connection/);
});

test('the check stops before running tests when Chrome is blocked', t => {
  if (process.platform === 'win32') return t.skip('Needs a shell stand-in');
  const dir = room(t), log = path.join(dir, 'calls');
  fs.writeFileSync(path.join(dir, 'node'), '#!/bin/sh\necho "$*" >> "$LOG"\n[ "$2" != "--ready" ]\n', { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'npm'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const result = childProcess.spawnSync(path.join(import.meta.dirname, '../tools/check.sh'), {
    env: { ...process.env, PATH: dir + path.delimiter + process.env.PATH, LOG: log },
  });
  assert.equal(fs.readFileSync(log, 'utf8'), 'tools/plan.js check\ntools/look.js --ready\n');
  assert.equal(result.status, 1);
});

test('the browser keeps waiting across reloads and reports unrelated errors', async t => {
  const file = path.join(room(t), 'reload.html');
  fs.writeFileSync(file, '<title>Reload</title>');
  let browser;
  try { browser = await chrome(); }
  catch (e) { if (e.code === 'NO_CHROME') return t.skip(e.message); throw e; }
  t.after(() => browser.close());
  const tab = await browser.open(pathToFileURL(file).href);
  await tab.until(`document.title === 'Reload' && new Promise(resolve => {
    const count = Number(sessionStorage.count || 0);
    if (count < 3) {
      sessionStorage.count = count + 1;
      location.reload();
    }
    setTimeout(() => resolve(count === 3), 200);
  })`);
  await assert.rejects(tab.until('missingFunction()'), /missingFunction is not defined/);
});

function platform(t, value) {
  const original = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { value });
  t.after(() => Object.defineProperty(process, 'platform', original));
}

test('a busy index never costs the other cards their saved work', t => {
  room(t);
  platform(t, 'win32');
  for (const id of ['1', '2', '3']) save('boats', id, { text: id });
  const read = fs.readFileSync, busy = Object.assign(Error('held'), { code: 'EBUSY' });
  let attempts = 0;
  t.mock.method(fs, 'readFileSync', (file, ...args) => {
    if (path.basename(file) === 'shipped.json' && ++attempts <= 10) throw busy;
    return read(file, ...args);
  });
  assert.throws(() => save('boats', '4', {}), error => {
    assert.equal(error.code, 'EBUSY');
    assert.equal(error.cause, busy);
    assert.match(error.message, /Check .*shipped\.json/);
    assert.equal(inspect(error), error.message); // The server logs the error itself.
    return true;
  });
  assert.equal(attempts, 10);
  assert.deepEqual(Object.keys(load('boats')), ['1', '2', '3']);
});

for (const os of ['win32', 'linux']) {
  test(os + ' handles a locked destination without leaving temporary files', t => {
    room(t);
    platform(t, os);
    const file = configFile(), move = fs.renameSync;
    writeJson(file, { port: 8000 });
    let attempts = 0;
    t.mock.method(fs, 'renameSync', (...args) => {
      if (++attempts <= 3) throw Object.assign(Error('held'), { code: 'EPERM' });
      return move(...args);
    });
    if (os === 'win32') writeJson(file, { port: 8001 });
    else assert.throws(() => writeJson(file, {}), { code: 'EPERM' });
    assert.equal(attempts, os === 'win32' ? 4 : 1);
    assert.equal(loadConfig().port, os === 'win32' ? 8001 : 8000);
    assert.deepEqual(fs.readdirSync(path.dirname(file)), ['config.json']);
  });
}

test('settings can start with a byte order mark', t => {
  room(t);
  writeJson(configFile(), {});
  fs.writeFileSync(configFile(), '\uFEFF{"port":8001}');
  assert.equal(loadConfig().port, 8001);
});

test('only Windows needs to exclude the current folder from program lookup', () => {
  for (const os of ['win32', 'linux']) {
    const script = "delete process.env.NoDefaultCurrentDirectoryInExePath;" +
      "Object.defineProperty(process, 'platform', { value: process.argv[1] });" +
      "await import('./src/config.js'); console.log(process.env.NoDefaultCurrentDirectoryInExePath)";
    const result = execFileSync(process.execPath, ['--input-type=module', '-e', script, os],
      { cwd: path.join(import.meta.dirname, '..'), encoding: 'utf8' });
    assert.equal(result.trim(), os === 'win32' ? '1' : 'undefined');
  }
});

test('Windows gives up on a held file and removes only its own temporary copy', t => {
  room(t);
  platform(t, 'win32');
  const file = configFile();
  writeJson(file, { port: 8000 });
  fs.writeFileSync(file + '.other.new', '');
  const move = t.mock.method(fs, 'renameSync', () => { throw Object.assign(Error('held'), { code: 'EACCES' }); });
  assert.throws(() => writeJson(file, {}), { code: 'EACCES' });
  assert.equal(move.mock.callCount(), 10);
  assert.equal(loadConfig().port, 8000);
  assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(), ['config.json', 'config.json.other.new']);
});

test('adding and saving from different spellings keeps one project and its original key', t => {
  const dir = room(t), cwd = path.join(dir, 'Boats'), other = path.join(dir, 'boats');
  fs.mkdirSync(cwd);
  if (!fs.existsSync(other)) return t.skip('This disk distinguishes case');
  fs.writeFileSync(path.join(cwd, 'agenttales.json'), '{"cards":[{"id":"1","title":"Sail","state":"done"}]}');
  const add = cli(['add', '../boats'], { cwd });
  assert.equal(add.code, 0, add.out);
  const saved = cli(['shipped', '1', '--say', 'Ready'], { cwd });
  const again = cli(['add', '.'], { cwd });
  assert.equal(saved.code, 0, saved.out);
  assert.equal(again.code, 0, again.out);
  assert.deepEqual(loadConfig().folders, [other]);
  assert.equal(load('file:' + other)['1'].text, 'Ready');
});

for (const os of ['win32', 'linux']) {
  test(os + ' checks the identity of the file opened for import', t => {
    const dir = room(t);
    fs.writeFileSync(path.join(dir, 'boats.json'), '{}');
    platform(t, os);
    const stat = fs.fstatSync;
    let field = 'dev';
    t.mock.method(fs, 'fstatSync', fd => {
      const s = stat(fd);
      s[field] += 1024;
      return s;
    });
    const read = () => plan(dir, []);
    assert.equal(read().readable, os === 'win32' ? 1 : 0);
    field = 'ino';
    assert.equal(read().files[0].why, 'file changed');
    if (os === 'win32') {
      field = 'birthtimeMs';
      assert.equal(read().files[0].why, 'file changed');
    }
  });
}

for (const os of ['win32', 'darwin']) {
  test(os + ' handles an unchanged stamp after 30 seconds', t => {
    platform(t, os);
    let now = 0, reads = 0;
    t.mock.method(Date, 'now', () => now);
    const watch = new Watch(), state = { project: { board: {
      stamp: () => 'same',
      read() {
        if (++reads === 3) throw Error('Busy');
        return { cards: [], steps: [], ideas: reads };
      },
    } } };
    watch.read(state);
    now = 29000;
    watch.read(state);
    assert.equal(reads, 1);
    now = 31000;
    watch.read(state);
    assert.equal(reads, os === 'win32' ? 2 : 1);
    if (os === 'win32') {
      now += 31000;
      watch.read(state);
      assert.equal(state.problem, 'Busy');
      assert.equal(state.board.ideas, 2);
      watch.read(state);
      assert.equal(state.board.ideas, 4);
    }
  });
}

for (const board of [file, backlog]) {
  test(board.name + ' reads the same project and cards with a byte order mark', t => {
    const dir = room(t), json = board === file;
    const name = path.join(dir, json ? 'agenttales.json' : 'backlog/tasks/1.md');
    fs.mkdirSync(path.dirname(name), { recursive: true });
    const text = json ? '{"name":"Boats","cards":[{"title":"Sail","state":"todo"}]}'
      : '---\r\nid: TASK-1\r\ntitle: Sail\r\nstatus: To Do\r\n---\r\n';
    function read(prefix) {
      fs.writeFileSync(name, prefix + text);
      const [project] = board.find({ folders: [dir] });
      return { name: project.name, cards: board.read(project).cards };
    }
    const plain = read('');
    assert.equal(plain.cards.length, 1);
    assert.deepEqual(read('\uFEFF'), plain);
  });
}

test('Backlog.md skips Unix installation folders on Windows', () => {
  for (const dir of ['/opt/homebrew/bin', '/usr/local/bin']) {
    assert.ok(!usualFolders('win32').includes(dir));
    assert.ok(usualFolders('darwin').includes(dir));
  }
});

test('Windows finds Kangentic under APPDATA', t => {
  platform(t, 'win32');
  const { APPDATA, KANGENTIC_DATA_DIR } = process.env;
  t.after(() => {
    for (const [key, value] of Object.entries({ APPDATA, KANGENTIC_DATA_DIR })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  delete process.env.KANGENTIC_DATA_DIR;
  process.env.APPDATA = 'D:/Profiles/Roaming';
  assert.equal(path.win32.normalize(dataDir()), path.win32.join(process.env.APPDATA, 'kangentic'));
});

test('Git for Windows reports its checkout with forward slashes', t => {
  const git = t.mock.method(childProcess, 'execFileSync', () => 'C:/Users/x/Boats/.git\r\n');
  syncBuiltinESMExports();
  t.after(() => { git.mock.restore(); syncBuiltinESMExports(); });
  assert.equal(path.win32.resolve(mainCheckout('C:/Users/x/tree')), 'C:\\Users\\x\\Boats');
});

test('the picture and its folder have legal Windows names', t => {
  const root = path.join(room(t), 'home', 'shipped');
  const key = 'file:' + path.win32.join('C:/Users/x', 'Boats');
  const picture = keep(key, 'card:1', 'sail.png', PNG(500, 400));
  const [folder] = fs.readdirSync(root);
  for (const name of [folder, picture.file]) assert.doesNotMatch(name, /[<>:"/\\|?*\x00-\x1f]|[. ]$/);
  assert.ok(fs.existsSync(path.join(root, folder, picture.file)));
});

const workflow = name => fs.readFileSync(path.join(import.meta.dirname, '../.github/workflows', name + '.yml'), 'utf8');

test('test jobs only read contents, pin both actions and keep inputs out of shell code', () => {
  for (const name of ['test', 'release', 'try']) {
    const job = workflow(name).split('\n  publish:')[0];
    const actions = [...job.matchAll(/\buses:\s*(\S+)/g)].map(m => m[1]);
    assert.equal(actions.length, 2);
    for (const [i, action] of ['checkout', 'setup-node'].entries())
      assert.match(actions[i], new RegExp('^actions/' + action + '@[0-9a-f]{40}$'));
    assert.equal(job.match(/\bpermissions:/g)?.length, 1);
    assert.match(job, /^permissions:\n  contents: read\n/m);
    assert.match(job, /persist-credentials: false/);
    for (const block of job.matchAll(/^ +(?:- )?run: .*\n(?:          .*\n)*/gm))
      assert.doesNotMatch(block[0], /inputs\./);
  }
});

test('try one file is manual only and quotes its file and optional pattern', () => {
  const yaml = workflow('try');
  assert.match(yaml, /^on:\n  workflow_dispatch:\n    inputs:/m);
  assert.deepEqual(yaml.split('\npermissions:')[0].match(/^  \w+:/gm), ['  workflow_dispatch:']);
  assert.match(yaml, /shell: bash/);
  assert.match(yaml, /--test-name-pattern="\$PATTERN"/);
  assert.match(yaml, /node --test -- "\$FILE"/);
});

test('Windows test shards cover each file once on both Node versions', () => {
  const yaml = workflow('test');
  assert.match(yaml, /workflow_dispatch:/);
  assert.match(yaml, /node --test --test-shard=\$\{\{ matrix.shard \}\}/);
  const rows = [...yaml.matchAll(/- \{ os: (\S+), node: '([^']+)', shard: '([^']+)' \}/g)]
    .map(([, os, node, shard]) => [os, node, shard]);
  const want = [];
  for (const os of ['ubuntu-latest', 'macos-latest', 'windows-latest']) {
    for (const node of os === 'ubuntu-latest' ? ['22.15.0', '24', '26'] : ['22.15.0', '24']) {
      const parts = os === 'windows-latest' ? ['1/2', '2/2'] : ['1/1'];
      for (const part of parts) want.push([os, node, part]);
    }
  }
  assert.deepEqual(rows.sort(), want.sort());
});

test('the two Windows parts discover every test file exactly once', t => {
  // Let Node shard inert files with the real names, without starting the suite again.
  const dir = room(t), root = path.resolve(import.meta.dirname, '..');
  const files = ['examples', 'menubar', 'site', 'test'].flatMap(folder =>
    fs.readdirSync(path.join(root, folder), { recursive: true })
      .filter(file => folder === 'test' ? file.endsWith('.js') : file.endsWith('.test.js'))
      .map(file => folder + '/' + file.replaceAll('\\', '/')));
  for (const file of files) {
    const name = path.join(dir, file);
    fs.mkdirSync(path.dirname(name), { recursive: true });
    fs.writeFileSync(name, 'console.log(' + JSON.stringify('found: ' + file) + ')');
  }
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const parts = [...workflow('test').matchAll(/windows-latest, node: '24', shard: '([^']+)'/g)];
  const found = parts.flatMap(([, shard]) => {
    const output = execFileSync(process.execPath, ['--test', '--test-reporter=tap', '--test-shard=' + shard],
      { cwd: dir, env, encoding: 'utf8' });
    return [...output.matchAll(/^# found: (.+)$/gm)].map(m => m[1]);
  });
  assert.deepEqual(found.sort(), files.sort());
});

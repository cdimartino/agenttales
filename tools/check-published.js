// node tools/check-published.js VERSION [--same-as reviewed.tgz]
// Exit 1 for a mismatch, 2 when we could not complete the check.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';

const win = process.platform === 'win32';
const hash = data => createHash('sha256').update(data).digest('hex');
const registry = process.env.AGENTTALES_TEST_REGISTRY || 'https://registry.npmjs.org';

// npm writes short paths and regular files for this package. Reject extensions,
// duplicate names and links instead of extracting untrusted entries to disk.
function files(bytes) {
  const tar = gunzipSync(bytes, { maxOutputLength: 10_000_000 });
  const entries = new Map();
  let i = 0;
  while (tar[i]) {
    const field = (offset, length) => tar.toString('utf8', i + offset, i + offset + length).split('\0')[0];
    const name = field(0, 100);
    assert.match(name, /^package\/[\w./-]+$/);
    assert.ok(!entries.has(name) && !name.split('/').includes('..'), name);
    assert.ok(field(156, 1) === '0' && !field(345, 155), 'Unsupported entry ' + name);
    const size = parseInt(field(124, 12), 8);
    const mode = parseInt(field(100, 8), 8);
    i += 512;
    assert.ok(size >= 0 && i + size <= tar.length, name);
    entries.set(name, { mode, hash: hash(tar.subarray(i, i + size)) });
    i += Math.ceil(size / 512) * 512;
  }
  assert.ok(entries.has('package/package.json') && !tar.subarray(i).some(Boolean), 'Incomplete or extra archive data');
  return entries;
}

async function get(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  assert.notEqual(response.status, 404, 'Missing package or version');
  if (!response.ok) throw Error('Registry returned ' + response.status);
  return response;
}

async function start(spec, demo, options) {
  const command = spec + (demo ? ' demo' : '');
  const child = spawn('npx', ['--yes', ...command.split(' '), '--no-open', '--port', '0'], {
    ...options, detached: !win, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(child, 'close');
  function stop(signal) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    if (win) execFileSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
    else process.kill(-child.pid, signal);
  }
  let ready = false;
  const timer = setTimeout(() => stop('SIGKILL'), 60000);
  try {
    let output = '';
    for await (const chunk of child.stdout.iterator({ destroyOnReturn: false })) {
      output += chunk;
      if (output.includes('Press Ctrl+C')) break;
    }
    ready = output.includes('Press Ctrl+C');
    const port = /http:\/\/localhost:(\d+)/.exec(output)?.[1];
    assert.ok(ready && port, command + ' failed to start');
    const { projects, problems } = await (await get('http://127.0.0.1:' + port + '/api/projects')).json();
    assert.deepEqual(problems, []);
    assert.deepEqual(projects.map(p => p.slug).sort(), demo ? ['ridgeline', 'stockwell', 'switchover'] : []);
    console.log('npx ' + command + ' showed ' + projects.length + ' projects');
  } finally {
    // EOF on a broken command can precede its exit event. Let it finish.
    if (ready) stop('SIGINT');
    const [code, signal] = await closed.finally(() => clearTimeout(timer));
    if (ready && !win) {
      assert.ok(code === 0 || code === 130 || signal === 'SIGINT', command + ' failed to stop cleanly');
      assert.deepEqual(fs.readdirSync(options.env.TMPDIR).filter(f => f.startsWith('agenttales-demo-')), []);
    }
  }
}

async function check(spec, version) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agenttales-check-'));
  const here = name => path.join(dir, name);
  const env = { PATH: process.env.PATH, HOME: here('home'), USERPROFILE: here('home'),
    APPDATA: here('app'), LOCALAPPDATA: here('local'), TMPDIR: here('tmp'), TMP: here('tmp'), TEMP: here('tmp'),
    AGENTTALES_HOME: here('settings'), KANGENTIC_DATA_DIR: here('boards'),
    npm_config_cache: here('cache'), npm_config_prefix: here('prefix'), npm_config_registry: registry + '/',
    npm_config_userconfig: here('userconfig'), npm_config_globalconfig: here('globalconfig'),
    npm_config_ignore_scripts: 'true', npm_config_update_notifier: 'false', npm_config_audit: 'false' };
  if (win) env.SystemRoot = process.env.SystemRoot;
  const options = { cwd: here('empty'), env, shell: win };
  try {
    for (const folder of [options.cwd, env.HOME, env.TMPDIR]) fs.mkdirSync(folder);
    const { stdout } = await promisify(execFile)('npx', ['--yes', spec, '--version'], { ...options, timeout: 60000 });
    assert.equal(stdout.trim(), version, 'Wrong version from npx ' + spec);
    for (const demo of [false, true]) await start(spec, demo, options);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function main(version, flag, file, ...rest) {
  assert.ok(version && /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version), 'Invalid version');
  assert.ok(!rest.length && (!flag || (flag === '--same-as' && file)), 'Expected VERSION [--same-as FILE.tgz]');
  assert.ok(registry === 'https://registry.npmjs.org' || /^http:\/\/127\.0\.0\.1:\d+$/.test(registry));
  const metadata = await (await get(registry + '/agenttales')).json();
  const tags = metadata['dist-tags'];
  console.log('Tags', tags);
  const release = metadata.versions[version];
  assert.ok(release && release.version === version && release.name === 'agenttales', 'Missing version ' + version);
  const { integrity, tarball } = release.dist;
  assert.equal(new URL(tarball).origin, registry);
  const bytes = Buffer.from(await (await get(tarball)).arrayBuffer());
  assert.equal('sha512-' + createHash('sha512').update(bytes).digest('base64'), integrity, 'Registry integrity mismatch');
  console.log('SHA-256', hash(bytes));
  if (file) {
    const reviewed = fs.readFileSync(file);
    const published = files(bytes), expected = files(reviewed);
    for (const name of new Set([...expected.keys(), ...published.keys()]))
      assert.deepEqual(published.get(name), expected.get(name), 'Different file ' + name);
    console.log(expected.size + ' files match, tarballs ' + (bytes.equals(reviewed) ? 'byte-identical' : 'differ'));
  }
  await check('agenttales@' + version, version);
  if (tags.latest === version) await check('agenttales', version);
  else console.log('Skipped plain npx because latest is not ' + version);
}

main(...process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = error.code === 'ERR_ASSERTION' ? 1 : 2;
});

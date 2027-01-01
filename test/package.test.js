import { links } from '../tools/links.js';
import { publish } from '../tools/site.js';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const json = file => JSON.parse(read(file));
const pkg = json(path.join(root, 'package.json'));
const win = process.platform === 'win32';
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'agenttales pack '));
const here = (...parts) => path.join(scratch, ...parts);
const cwd = here('empty');
const env = {
  PATH: here('bin') + path.delimiter + process.env.PATH,
  HOME: here('home'), USERPROFILE: here('home'), APPDATA: here('app'), LOCALAPPDATA: here('local'),
  TMPDIR: here('tmp'), TMP: here('tmp'), TEMP: here('tmp'), GIT_CEILING_DIRECTORIES: scratch,
  AGENTTALES_HOME: here('settings'), KANGENTIC_DATA_DIR: here('boards'), AGENTTALES_LOGIN_LABEL: 'test.agenttales.pack',
  npm_config_cache: here('cache'), npm_config_prefix: here('prefix'), npm_config_userconfig: here('npmrc'),
  npm_config_offline: 'true', npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_fund: 'false',
};
if (win) env.SystemRoot = process.env.SystemRoot;
const options = { cwd, env, timeout: 30000, encoding: 'utf8' };
const quote = value => win ? '"' + value + '"' : value;
const npm = (program, args, dir = cwd) => execFileSync(program, args, { ...options, cwd: dir, shell: win });
let pack, tarball, installed;
const fromPackage = file => path.join(installed, file);

before(() => {
  for (const dir of [cwd, env.HOME, env.TMPDIR, here('bin')]) fs.mkdirSync(dir);
  for (const name of ['launchctl', 'systemctl', 'open', 'xdg-open']) {
    fs.writeFileSync(here('bin', name + (win ? '.cmd' : '')), win ? '@exit /b 1\r\n' : '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  }
  const result = npm('npm', ['pack', '--json', '--pack-destination', quote(scratch)], root);
  [pack] = Object.values(JSON.parse(result));
  tarball = here(pack.filename);
  const version = npm('npx', ['--yes', '--package', quote(tarball), 'agenttales', '--version']);
  assert.equal(version.trim(), pkg.version);
  const cache = here('cache', '_npx');
  const copies = fs.readdirSync(cache).map(id => path.join(cache, id, 'node_modules', 'agenttales')).filter(fs.existsSync);
  assert.equal(copies.length, 1);
  [installed] = copies;
});

after(() => fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 5 }));

test('only published pages count visits, never the installed app or its demo', () => {
  const out = here('pages');
  publish(out);
  const counter = /goatcounter|gc\.zgo\.at|\bcount\.js\b/i;
  for (const {path: file} of pack.files) {
    assert.doesNotMatch(file, counter);
    if (!/\.(png|mp4|wav)$/.test(file)) assert.doesNotMatch(read(fromPackage(file)), counter, file);
  }
  const pages = fs.readdirSync(out, {recursive: true}).filter(file => file.endsWith('.html'));
  assert.equal(pages.length, 6);
  for (const file of pages) {
    const html = read(path.join(out, file));
    const source = read(path.join(root, 'site', file));
    assert.doesNotMatch(source, counter);
    const csp = text => text.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.equal(csp(html), csp(source).replace("connect-src 'none'; ", '') +
      '; connect-src https://vimrc.goatcounter.com', file);
    assert.equal(html.match(/src="(?:\.\.\/)?count\.js(?:\?v=\d+)?"/g)?.length, 1, file);
    assert.ok(html.includes('This site counts visits without cookies, and the AgentTales app collects no usage data.'), file);
  }
});

const privateContent = /(?:\/Users\/|\/home\/(?!linuxbrew\/)|[A-Z]:[\\/]+Users[\\/]+)[\w.-]+|\b\d{12}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|(?:npm_|gh[pousr]_|github_pat_)[\w-]{30,}|-----BEGIN [\w ]*PRIVATE KEY-----/i;
test('private package content is detected', () => {
  for (const sample of ['npm_' + 'a'.repeat(36), 'AKIA' + 'X'.repeat(16), 'ghp_' + 'a'.repeat(36),
    '-----BEGIN ' + 'PRIVATE KEY-----', '1234' + '56789012', 'someone' + '@example.org'])
    assert.match(sample, privateContent);
});

test('the package holds only what it needs', t => {
  for (const size of [fs.statSync(tarball).size, pack.unpackedSize]) assert.ok(size < 6_000_000, size + ' bytes');
  const files = pack.files.map(f => f.path);
  const required = ['LICENSE', 'README.md', 'package.json', 'bin/agenttales.js', 'docs/looks.md', 'docs/make-a-look.md',
    '.claude-plugin/plugin.json', '.claude-plugin/marketplace.json', 'skills/show-what-shipped/SKILL.md', 'skills/make-a-look/SKILL.md'];
  for (const file of required) assert.ok(files.includes(file), file);
  for (const name of ['ridgeline', 'stockwell', 'switchover']) assert.ok(files.includes('examples/' + name + '/agenttales.json'), name);
  for (const file of files) {
    if (!required.includes(file)) {
      assert.match(file, /^(?:src\/[\w/-]+\.js|web\/[\w/-]+\.(?:js|css|html|svg)|examples\/(?:ridgeline|stockwell|switchover)\/(?:agenttales\.json|\.agenttales\/look\/(?:look\.json|[\w-]+\.svg)|pictures\/[\w-]+\.(?:png|mp4|wav)))$/);
    }
    if (!/\.(png|mp4|wav)$/.test(file)) {
      assert.doesNotMatch(read(fromPackage(file)), privateContent, file);
    }
  }
  assert.equal(pkg.repository.url, 'git+' + links().github + '.git');
  return t.test('only tracked files', { skip: !fs.existsSync(path.join(root, '.git')) && 'Export without Git metadata' }, () => {
    const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0'));
    assert.deepEqual(files.filter(file => !tracked.has(file)), []);
  });
});

test('versions agree', () => {
  assert.equal(json(fromPackage('.claude-plugin/plugin.json')).version, pkg.version);
  const market = json(fromPackage('.claude-plugin/marketplace.json'));
  assert.equal(market.plugins[0].version, undefined);
  const heading = read(path.join(root, 'CHANGELOG.md')).match(/^## (.+)$/m)[1];
  assert.equal(heading.split(',')[0], pkg.version);
  if (process.env.GITHUB_REF_TYPE === 'tag') {
    assert.equal(process.env.GITHUB_REF_NAME, 'v' + pkg.version);
    assert.doesNotMatch(heading, /not released/i);
  }
});

test('the plugin and its skills are in the package', () => {
  const plugin = json(fromPackage('.claude-plugin/plugin.json'));
  const market = json(fromPackage('.claude-plugin/marketplace.json'));
  assert.equal(plugin.name, pkg.name);
  assert.equal(plugin.author.name, market.owner.name);
  assert.ok(market.description);
  assert.equal(market.name, pkg.name);
  assert.equal(market.plugins[0].name, pkg.name);
  assert.equal(market.plugins[0].source, './');
  for (const name of ['make-a-look', 'show-what-shipped']) {
    assert.ok(read(fromPackage('skills/' + name + '/SKILL.md')).startsWith('---\nname: ' + name + '\n'));
  }
});

const bin = 'bin/agenttales.js';
function cli(...args) {
  const result = spawnSync(process.execPath, [fromPackage(bin), ...args], { ...options, env: { ...env, CHROME: here('absent') } });
  assert.equal(result.status, 0, args.join(' ') + '\n' + result.stdout + result.stderr);
  return result.stdout;
}

function refused(...args) {
  const result = spawnSync(process.execPath, [fromPackage(bin), ...args], options);
  assert.equal(result.status, 1, result.stdout);
  return result.stderr;
}

// npx starts a shell and a grandchild. Stop the whole test group, as Ctrl+C would.
async function serve(command, check, temp = env.TMPDIR) {
  const npx = command === 'npx';
  const args = npx ? ['--yes', '--package', quote(tarball), 'agenttales'] : [fromPackage(bin)];
  if (command !== 'open') args.push('demo');
  const child = spawn(npx ? 'npx' : process.execPath, [...args, '--no-open', '--port', '0'], {
    cwd, env: { ...env, TMPDIR: temp, TEMP: temp, TMP: temp }, shell: npx && win, detached: !win, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(child, 'close');
  function stop(signal) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
    if (win) execFileSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], options);
    else process.kill(-child.pid, signal);
  }
  const timer = setTimeout(() => stop('SIGKILL'), 30000);
  try {
    let output = '';
    for await (const chunk of child.stdout.iterator({ destroyOnReturn: false })) {
      output += chunk;
      if (output.includes('Press Ctrl+C')) break;
    }
    const port = /localhost:(\d+)/.exec(output)?.[1];
    assert.ok(port, output);
    const get = async route => {
      assert.match(route, /^\/(?!\/)/);
      const response = await fetch('http://127.0.0.1:' + port + route, { redirect: 'error', signal: AbortSignal.timeout(10000) });
      assert.equal(response.status, 200, route);
      return response;
    };
    const html = await (await get('/')).text();
    assert.match(html, /<title>AgentTales/);
    const { projects, problems } = await (await get('/api/projects')).json();
    assert.deepEqual(problems, []);
    await check(get, html, projects.map(p => p.slug).sort());
  } finally {
    if (command === 'demo') {
      // Simulate the terminal interrupt followed by npm forwarding it.
      child.kill('SIGINT');
      await wait(2);
      child.kill('SIGINT');
    } else stop('SIGINT');
    const result = await closed.finally(() => clearTimeout(timer));
    if (!win && !npx) assert.deepEqual(result, [0, null]);
  }
}

test('every command works from the package', async () => {
  assert.match(cli('--help'), /agenttales demo/);
  assert.match(refused('unknown'), /no "unknown" command/);
  const command = 'npx agenttales';
  const project = here('boats');
  fs.mkdirSync(project);
  fs.writeFileSync(here('boats', 'agenttales.json'), JSON.stringify({
    name: 'Boats', cards: [{ id: '1', title: 'Harbour map', state: 'done' }],
  }));
  const trials = {
    add() {
      const message = cli('add', project);
      assert.match(message, /Watching boats/);
      assert.ok(message.includes('run ' + command), message);
    },
    status() {
      assert.match(cli('status'), /Boats: 1 of 1 done/);
      assert.deepEqual(JSON.parse(cli('status', '--json')).projects.map(p => [p.name, p.done, p.total]), [['Boats', 1, 1]]);
    },
    doctor() {
      for (const args of [[], ['--report']]) {
        assert.ok(cli('doctor', '--port', '0', ...args).includes('AgentTales ' + pkg.version + ', Node ' + process.versions.node));
      }
    },
    import() {
      fs.mkdirSync(here('old'));
      fs.writeFileSync(here('old', 'boats.json'), JSON.stringify({ 1: { text: 'An earlier map' } }));
      assert.match(cli('import', here('old')), /To bring in: 1[^]*Nothing has been changed/);
      assert.match(cli('import', here('old'), '--yes'), /Brought in 1 piece/);
      assert.match(cli('import', here('old')), /Already there: 1/);
    },
    shipped() {
      const picture = fromPackage('examples/ridgeline/pictures/maps-with-no-signal.png');
      fs.copyFileSync(picture, here('boats', 'map.png'));
      assert.match(cli('shipped', '1', '--project', 'boats', '--say', 'Find a berth', '--show', here('boats', 'map.png')),
        /Saved for Boats, card 1: a description and 1 file/);
      const copy = fs.readdirSync(env.AGENTTALES_HOME, { recursive: true }).find(f => f.endsWith('.png'));
      assert.ok(copy);
      assert.ok(fs.readFileSync(here('settings', copy)).equals(fs.readFileSync(picture)));
    },
    look() {
      assert.match(cli('look', 'list'), /boats \(Boats\)/);
      assert.ok(cli('look', 'start', 'boats').includes(command + ' look check boats'));
      const look = here('settings', 'looks', 'boats', 'look.json');
      fs.writeFileSync(look, '{}');
      fs.writeFileSync(here('settings', 'looks', 'boats', 'notes.md'), 'Plain harbour chart. No artwork.');
      assert.match(cli('look', 'start', 'boats'), /Second try/);
      assert.match(cli('look', 'check', 'boats'), /Nobody has seen this look yet/);
      assert.match(cli('look', 'off', 'boats'), /turned off/);
      assert.match(cli('look', 'on', 'boats'), /is on/);
      fs.writeFileSync(look, '{ }');
      assert.match(cli('look', 'back', 'boats'), /Restored/);
      assert.match(cli('look', 'share', 'boats'), /Copied/);
      assert.equal(read(here('boats', '.agenttales', 'look', 'look.json')), '{}');
    },
    login() {
      assert.match(cli('login', 'status'), /login is off/);
      assert.match(cli('login', 'off'), /already off/);
      assert.match(refused('login', 'on', '--dry-run'), process.getuid?.() === 0 ? /sudo/ : /npx copy will disappear/);
    },
    open: () => serve('open', (_get, _html, projects) => assert.deepEqual(projects, ['boats'])),
    remove() {
      const message = cli('remove', 'boats');
      assert.match(message, /Boats is hidden/);
      assert.ok(message.includes(command + ' add boats'), message);
      assert.deepEqual(JSON.parse(cli('status', '--json')).projects, []);
    },
    demo() {
      assert.match(cli('demo', '--remove'), /There is no demo to remove/);
    },
  };
  assert.deepEqual(fs.readdirSync(fromPackage('src/commands')).sort(), Object.keys(trials).map(k => k + '.js').sort());
  for (const trial of Object.values(trials)) await trial();
});

test('the demo runs from the package through npx', async t => {
  const folders = () => fs.readdirSync(env.TMPDIR).filter(name => name.startsWith('agenttales-demo-'));
  await serve('npx', async (get, html, projects) => {
    assert.equal(folders().length, 1);
    assert.deepEqual(projects, ['ridgeline', 'stockwell', 'switchover']);
    for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok((await (await get(url)).arrayBuffer()).byteLength, url);
    const signal = AbortSignal.timeout(15000);
    const samples = new Map();
    while (samples.size < 3) {
      const page = await (await get('/api/projects/ridgeline')).json();
      for (const { kind, src } of page.shipped.flatMap(piece => piece.media)) samples.set(kind, src);
      if (samples.size < 3) await wait(100, null, { signal });
    }
    for (const kind of ['image', 'video', 'audio']) {
      const response = await get(samples.get(kind));
      assert.ok(response.headers.get('content-type').startsWith(kind + '/'));
      assert.ok((await response.arrayBuffer()).byteLength);
    }
  });
  await t.test('SIGINT clears the temporary demo', { skip: win && 'Windows process termination does not deliver SIGINT' }, () => {
    assert.deepEqual(folders(), []);
    assert.match(cli('demo', '--remove'), /There is no demo to remove/);
  });
});

test('a forwarded SIGINT cannot interrupt cleanup of a settled demo', {
  skip: win && 'Windows process termination does not deliver SIGINT',
}, async () => {
  const temp = here('interrupts');
  fs.mkdirSync(temp);
  for (let attempt = 0; attempt < 4; attempt++) {
    await serve('demo', async (get, _html, projects) => {
      assert.deepEqual(projects, ['ridgeline', 'stockwell', 'switchover']);
      const signal = AbortSignal.timeout(15000);
      for (const slug of projects) {
        while ((await (await get('/api/projects/' + slug)).json()).looking !== null) {
          await wait(50, null, { signal });
        }
      }
      assert.equal(fs.readdirSync(temp).length, 1);
    }, temp);
    assert.deepEqual(fs.readdirSync(temp), []);
  }
});

test('a lasting install can start at login', { skip: process.getuid?.() === 0 && 'Login items refuse root' }, () => {
  npm('npm', ['install', '-g', '--prefix', quote(here('prefix')), quote(tarball)]);
  const entry = here('prefix', win ? '' : 'lib', 'node_modules', 'agenttales', bin);
  const login = (...args) => execFileSync(process.execPath, [entry, 'login', ...args], options);
  const listing = () => fs.readdirSync(scratch, { recursive: true }).sort();
  const before = listing();
  assert.ok(login('on', '--dry-run').includes(fs.realpathSync(entry)));
  assert.match(login('status'), /login is off/);
  assert.deepEqual(listing(), before);
});

// A dry run succeeds even when private. Exercise npm against a loopback registry
// with a separate, disposable package and a positive control.
test('npm refuses a private package', async t => {
  if (Object.hasOwn(pkg, 'private')) assert.equal(pkg.private, true);
  const uploads = [];
  const registry = createServer((req, res) => {
    req.resume();
    if (req.method === 'PUT') uploads.push(req.url);
    res.writeHead(req.method === 'PUT' ? 201 : 404, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
  registry.listen(0, '127.0.0.1');
  await once(registry, 'listening');
  t.after(() => registry.close());
  const host = '127.0.0.1:' + registry.address().port;
  const dir = here('standin');
  fs.mkdirSync(dir);
  fs.writeFileSync(here('standin', '.npmrc'), 'registry=http://' + host + '/\n//' + host + '/:_authToken=made-up\n');
  const publish = async fields => {
    const fixture = { name: 'made-up-standin-package', version: '1.0.0', ...fields };
    fs.writeFileSync(here('standin', 'package.json'), JSON.stringify(fixture));
    await promisify(execFile)('npm', ['publish', '--registry=http://' + host + '/', '--ignore-scripts'], {
      ...options, cwd: dir, shell: win,
    });
  };
  await assert.rejects(publish({ private: true }), /EPRIVATE/);
  assert.deepEqual(uploads, []);
  await publish({});
  assert.deepEqual(uploads, ['/made-up-standin-package']);
});

test('a release waits for the owner and the full test matrix', () => {
  const workflow = name => read(path.join(root, '.github/workflows', name + '.yml'));
  const release = workflow('release');
  const [header, tests, publish] = release.split(/^  (?:test|publish):\n/m);
  assert.equal(header.split('\non:\n')[1].split('\npermissions:')[0].trim(), "push: { tags: ['v*'] }");
  assert.match(header, /permissions:\n  contents: read\n/);
  for (const job of [tests, publish]) assert.match(job, /^    if: vars\.NPM_RELEASES == 'on'$/m);
  const matrix = job => job.match(/^      matrix:\n(?:        .+\n)+/m)[0];
  assert.equal(matrix(tests), matrix(workflow('test')));
  assert.match(tests, /^      - run: node --test --test-shard=\$\{\{ matrix.shard \}\}$/m);
  assert.match(publish, /^    needs: test$/m);
  assert.match(publish, /^    environment: npm$/m);
  assert.match(publish, /^      id-token: write$/m);
  assert.equal(release.match(/id-token:/g).length, 1);
  assert.match(publish, /^      - run: npm publish --provenance --access public$/m);
  assert.doesNotMatch(release, /secrets\b|NODE_AUTH_TOKEN|_authToken|NPM_TOKEN/i);
  const actions = release.match(/uses: .+/g);
  assert.equal(actions.length, 4);
  for (const action of actions) assert.match(action, /^uses: actions\/(checkout|setup-node)@[a-f0-9]{40}(?: #.*)?$/);
});

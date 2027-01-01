import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const tool = path.join(root, 'tools/check-published.js');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json')));
const version = pkg.version;

test('the manual published check is read only and covers the supported platforms', () => {
  const flow = fs.readFileSync(path.join(root, '.github/workflows/published.yml'), 'utf8');
  assert.match(flow, /on:\s+workflow_dispatch:/);
  assert.match(flow, /permissions:\s+contents: read/);
  assert.doesNotMatch(flow, /: write|secrets\b|run:.*\$\{\{/);
  for (const os of ['ubuntu', 'macos', 'windows']) assert.match(flow, new RegExp(os + "-latest, node: '24'"));
  assert.match(flow, /22\.15\.0/);
  assert.match(flow, /npm@12\.2\.3/);
  assert.match(flow, /VERSION: \$\{\{ inputs.version \}\}/);
  assert.match(flow, /node tools\/check-published.js "\$VERSION"/);
  for (const action of flow.match(/uses: .+/g)) assert.match(action, /^uses: actions\/[\w-]+@[a-f0-9]{40}/);
});

test('check the published bytes and both starts against a disposable registry', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'published-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const env = { PATH: process.env.PATH, HOME: dir, USERPROFILE: dir, npm_config_offline: 'true',
    npm_config_cache: path.join(dir, 'cache') };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  function pack(cwd) {
    execFileSync('npm', ['pack', '--silent', '--ignore-scripts'], { cwd, env, shell: process.platform === 'win32' });
    return fs.readFileSync(path.join(cwd, 'agenttales-' + version + '.tgz'));
  }
  const fixture = path.join(dir, 'fixture');
  fs.mkdirSync(fixture);
  for (const file of [...pkg.files, 'package.json', 'README.md', 'LICENSE'])
    fs.cpSync(path.join(root, file), path.join(fixture, file), { recursive: true });
  const good = pack(fixture);
  const reference = path.join(dir, 'reference.tgz');
  fs.writeFileSync(reference, good);
  let bytes = good, latest = version, badHash = false;
  const server = createServer((req, res) => {
    if (req.url === '/agenttales.tgz') return res.end(bytes);
    if (req.url !== '/agenttales') return res.writeHead(404).end();
    const dist = { tarball: env.AGENTTALES_TEST_REGISTRY + '/agenttales.tgz',
      integrity: 'sha512-' + createHash('sha512').update(badHash ? 'wrong' : bytes).digest('base64') };
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ name: pkg.name, 'dist-tags': { latest, next: version },
      versions: { [version]: { ...pkg, dist } } }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  env.AGENTTALES_TEST_REGISTRY = 'http://127.0.0.1:' + server.address().port;
  const run = (...args) => promisify(execFile)(process.execPath, [tool, ...args], { cwd: dir, env, timeout: 120000 });
  const fails = (pattern, ...args) => assert.rejects(run(...args), e => e.code === 1 && pattern.test(e.stderr));
  const same = [version, '--same-as', reference];
  const { stdout } = await run(...same);
  assert.match(stdout, /byte-identical/);
  assert.match(stdout, /npx agenttales demo.*3 projects/);
  await fails(/version/, '0.0.0');
  await fails(/version/, '1.2.3;echo');
  badHash = true;
  await fails(/integrity/, ...same);
  badHash = false;
  const extra = path.join(fixture, 'src/extra.js');
  fs.writeFileSync(extra, 'export {};');
  bytes = pack(fixture);
  await fails(/extra.js/, ...same);
  fs.unlinkSync(extra);
  const bin = path.join(fixture, pkg.bin.agenttales);
  fs.appendFileSync(bin, '\n// different\n');
  bytes = pack(fixture);
  await fails(/bin\/agenttales.js/, ...same);
  fs.writeFileSync(bin, '#!/usr/bin/env node\nconsole.log("9.9.9")\n');
  bytes = pack(fixture);
  await fails(/version/, version);
  fs.copyFileSync(path.join(root, pkg.bin.agenttales), bin);
  bytes = pack(fixture);
  latest = '0.0.0';
  assert.match((await run(version)).stdout, /Skipped plain npx/);
  fs.writeFileSync(path.join(fixture, 'src/commands/demo.js'), 'export const run = () => console.log("http://localhost:1");');
  bytes = pack(fixture);
  await fails(/demo/, version);
});

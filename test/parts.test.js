import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { commands } from '../src/cli.js';
import { saveConfig } from '../src/config.js';
import { serve } from '../src/server.js';
import { Watch } from '../src/watch.js';
import { chrome, ready } from '../tools/look.js';
import { cli, room } from './help.js';

function copy(t) {
  const dir = room(t), root = path.join(dir, 'copy');
  for (const item of ['bin', 'src', 'web', 'examples', 'package.json']) {
    fs.cpSync(path.join(import.meta.dirname, '..', item), path.join(root, item), { recursive: true });
  }
  const file = name => path.join(root, name);
  const load = name => import(pathToFileURL(file(name)));
  const run = (...args) => spawnSync(process.execPath, [file('bin/agenttales.js'), ...args], { encoding: 'utf8' });
  return { dir, file, load, run };
}

test('new files alone add a command, a doctor check and a styled section with its own data', async t => {
  ready();
  const { dir, file, load, run } = copy(t);
  fs.writeFileSync(file('src/commands/wave.js'), `
    export const order = 15, help = '  agenttales wave';
    export const options = { greeting: { type: 'string' }, json: { type: 'boolean' } };
    export function run(v) { console.log(v.greeting); }
    export function check() { return [{ ok: true, say: 'Ready to wave' }, { ok: false, say: 'No hat' }]; }
  `, { flag: 'wx' });
  const wave = run('wave', '--greeting', 'Hello');
  assert.equal(wave.status, 0, wave.stderr);
  assert.equal(wave.stdout, 'Hello\n');
  assert.match(run('--help').stdout, /open the dashboard\n  agenttales wave\n  agenttales demo/);
  const doctor = run('doctor');
  assert.match(doctor.stdout, /OK: Ready to wave\nProblem: No hat\nBoards it can read:/);
  assert.equal(doctor.status, 1);

  fs.mkdirSync(file('web/hello'));
  fs.writeFileSync(file('web/hello/hello.js'), `
    import { put, esc } from '../page.js';
    export const order = 25;
    export function project(d) { put('hello', esc(d.hello)); }
  `);
  fs.writeFileSync(file('web/hello/hello.css'), '#hello { padding: 17px }');
  fs.writeFileSync(file('web/hello/data.js'), `
    export function page(project, board) { return { hello: project.name + ' has ' + board.cards.length }; }
  `);
  fs.writeFileSync(path.join(dir, 'agenttales.json'), '{"name":"Waves","cards":[]}');
  saveConfig({ folders: [dir] });
  const { Watch } = await load('src/watch.js'), { serve } = await load('src/server.js');
  const w = new Watch();
  await w.find();
  w.read(w.state.get('waves'));
  const server = await serve(w, { port: 0 });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.match(await (await fetch(base + '/parts.js')).text(), /hello\/hello\.js/);
  assert.match(await (await fetch(base + '/parts.css')).text(), /#hello/);
  assert.equal((await fetch(base + '/hello/data.js')).status, 404);
  assert.equal((await (await fetch(base + '/api/projects/waves')).json()).hello, 'Waves has 0');
  await t.test('the new section renders in order in Chrome', async t => {
    let browser;
    try { browser = await chrome(); }
    catch (e) { if (e.code === 'NO_CHROME') return t.skip(e.message); throw e; }
    t.after(() => browser.close());
    const p = await browser.open(base + '/p/waves');
    await p.until(`document.querySelector('#live')?.textContent.startsWith('Up to date')`);
    assert.deepEqual(p.errors, []);
    assert.equal(await p.eval("document.getElementById('made-up')"), null);
    assert.equal(await p.eval(`document.querySelector('#map + #hello')?.textContent`), 'Waves has 0');
    assert.equal(await p.eval(`getComputedStyle(document.querySelector('#hello')).paddingTop`), '17px');
  });
});

test('every command has help, order and a runner, conflicting options name both commands', async t => {
  const { file, run } = copy(t);
  const list = await commands(), help = cli(['--help']).out;
  for (const filename of fs.readdirSync(file('src/commands')).filter(f => f.endsWith('.js'))) {
    const command = list.get(filename.slice(0, -3));
    assert.ok(Number.isFinite(command.order), filename);
    assert.equal(typeof command.run, 'function', filename);
    assert.ok(command.help && help.includes(command.help), filename);
  }
  assert.match(cli(['constructor']).out, /no "constructor" command/);
  fs.writeFileSync(file('src/commands/bad.js'), "export const options = { json: { type: 'string' } };");
  const bad = run('--help');
  assert.equal(bad.status, 1);
  for (const word of ['bad', 'status', '--json']) assert.ok(bad.stderr.includes(word), bad.stderr);
});

test('the server only serves page files, never data modules or paths from the request', async t => {
  room(t);
  const server = await serve(new Watch(), { port: 0 });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const port = server.address().port;
  // Use the raw request target so the client cannot simplify the path first.
  function status(path, Host = `localhost:${port}`) {
    return new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port, path, headers: { Host } }, r => {
        r.resume();
        resolve(r.statusCode);
      }).on('error', reject);
    });
  }
  assert.equal(await status('/parts.js'), 200);
  assert.equal(await status('/parts.js', `other.example:${port}`), 403);
  for (const url of ['/shipped/data.js', '/index.html', '/server.js', '/ask/../../package.json', '/ask/%2e%2e/app.js', '/ask/']) {
    assert.equal(await status(url), 404, url);
  }
});

test('demo includes nested projects and isolates duplicate and unsafe folder names', async t => {
  const { dir, file } = copy(t);
  for (const [folder, name] of [['more/a', 'Twin'], ['more/b', 'Twin'], ['more/c', '../../outside']]) {
    const dest = file('examples/' + folder);
    fs.mkdirSync(dest, { recursive: true });
    const cards = [{ title: folder, state: 'done', startedAt: 2, finishedAt: 1 }];
    fs.writeFileSync(path.join(dest, 'agenttales.json'), JSON.stringify({ name, cards }));
  }
  const child = spawn(process.execPath, [file('bin/agenttales.js'), 'demo', '--no-open'], {
    env: { ...process.env, TMPDIR: dir, TEMP: dir, TMP: dir }, timeout: 20000,
  });
  const closed = once(child, 'close');
  try {
    let output = '';
    child.stderr.on('data', chunk => { output += chunk; });
    for await (const chunk of child.stdout) {
      output += chunk;
      if (output.includes('Press Ctrl+C')) break;
    }
    const port = /localhost:(\d+)/.exec(output)?.[1];
    assert.ok(port, output);
    const url = 'http://127.0.0.1:' + port + '/api/projects';
    const { projects } = await (await fetch(url)).json();
    const extra = projects.filter(p => ['Twin', '../../outside'].includes(p.name));
    assert.equal(extra.length, 3);
    const titles = [];
    for (const { slug } of extra) {
      const { cards: [card] } = await (await fetch(url + '/' + slug)).json();
      titles.push(card.title);
      assert.equal(Date.parse(card.finishedAt) - Date.parse(card.startedAt), 86400000);
    }
    assert.deepEqual(titles.sort(), ['more/a', 'more/b', 'more/c']);
    const temp = fs.readdirSync(dir).find(f => f.startsWith('agenttales-demo-'));
    const root = path.join(dir, temp);
    const { folders } = JSON.parse(fs.readFileSync(path.join(root, 'home/config.json')));
    for (const folder of folders) assert.ok(folder.startsWith(root + path.sep), folder);
  } finally {
    child.kill('SIGINT');
    await closed;
  }
});

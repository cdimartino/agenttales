import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { chrome } from '../tools/look.js';
import { ratio } from '../web/looks/colour.js';
import { cli, room } from './help.js';

function scratch(t) {
  const dir = room(t), tmp = path.join(dir, 'temp');
  fs.mkdirSync(tmp);
  return { dir, tmp, env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp } };
}

async function start(t, env) {
  const child = spawn(process.execPath, ['bin/agenttales.js', 'demo', '--no-open'], { env });
  t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL'); });
  const closed = once(child, 'close');
  let output = '';
  child.stderr.on('data', b => output += b);
  const url = await new Promise((resolve, reject) => {
    child.stdout.on('data', b => {
      output += b;
      const match = /http:\/\/localhost:(\d+),/.exec(output);
      if (match) resolve('http://127.0.0.1:' + match[1]);
    });
    child.once('close', () => reject(Error(output)));
  });
  return { url, output: () => output, stop(signal) { child.kill(signal); return closed; } };
}

for (const [signal, delay] of [['SIGINT', 0], ['SIGINT', 100], ['SIGINT', 400], ['SIGHUP', 0]]) {
  test(`demo cleans up even during picture collection (${signal} after ${delay} ms)`, { skip: process.platform === 'win32' }, async t => {
    const { env, tmp } = scratch(t);
    const demo = await start(t, env);
    if (delay) await wait(delay);
    assert.deepEqual(await demo.stop(signal), [0, null]);
    assert.deepEqual(fs.readdirSync(tmp), []);
  });
}

const mark = 'made-by-agenttales-demo.json';
const local = (env, ...args) => cli(args, { env, timeout: 10000 });
function remove(env) {
  const result = local(env, 'demo', '--remove');
  assert.equal(result.code, 0, result.out);
  return result.out;
}

function snapshot(dir) {
  const entries = {};
  function visit(folder) {
    for (const item of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, item.name);
      entries[path.relative(dir, file)] = item.isDirectory() ? 'folder' : item.isSymbolicLink() ?
        fs.readlinkSync(file) : createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      if (item.isDirectory()) visit(file);
    }
  }
  visit(dir);
  return entries;
}

test('remove leaves real projects, their settings, lookalikes and copied or broken marks alone', async t => {
  const { dir, tmp, env } = scratch(t);
  assert.match(remove(env), /no demo/i);
  const demo = await start(t, env);
  const folder = path.join(tmp, fs.readdirSync(tmp)[0]);
  const mine = path.join(tmp, 'agenttales-demo-mine');
  fs.mkdirSync(mine);
  fs.writeFileSync(path.join(mine, 'agenttales.json'), '{"name":"Ridgeline","cards":[]}');
  const edited = path.join(dir, 'mine');
  fs.cpSync('examples/switchover', edited, { recursive:true });
  fs.appendFileSync(path.join(edited, 'agenttales.json'), '\n');
  for (const f of [mine, edited]) assert.equal(local(env, 'add', f).code, 0);
  if (process.platform !== 'win32') fs.symlinkSync(mine, path.join(tmp, 'agenttales-demo-link'));
  const own = snapshot(env.AGENTTALES_HOME);
  try {
    const live = remove(env);
    assert.match(live, /running.*Ctrl\+C/);
    assert.match(live, /agenttales-demo-mine/);
    assert.equal((await (await fetch(demo.url + '/api/projects')).json()).projects.length, 3);
  } finally { await demo.stop('SIGKILL'); }
  fs.writeFileSync(path.join(folder, 'home/answers.json'), '[]');
  const copy = path.join(tmp, 'agenttales-demo-copy');
  fs.cpSync(folder, copy, { recursive:true });
  for (const bad of ['broken', 'directory', 'wrong']) {
    const place = path.join(tmp, 'agenttales-demo-' + bad), file = path.join(place, mark);
    fs.mkdirSync(path.join(place, 'home'), { recursive:true });
    fs.writeFileSync(path.join(place, 'home/keep'), 'keep');
    if (bad === 'directory') fs.mkdirSync(file);
    else fs.writeFileSync(file, bad === 'broken' ? '{' : JSON.stringify({ folder: place }));
  }
  // A renamed original has the same inode and a valid mark, but a different path.
  const moved = path.join(tmp, 'agenttales-demo-moved');
  fs.renameSync(folder, moved);
  const untouched = snapshot(tmp);
  assert.match(remove(env), /no demo/i);
  assert.deepEqual(snapshot(tmp), untouched);
  fs.renameSync(moved, folder);
  const before = snapshot(dir);
  for (const key in before) if (key === path.relative(dir, folder) || key.startsWith(path.relative(dir, folder) + path.sep)) delete before[key];
  const output = remove(env);
  assert.ok(output.includes(folder) && output.indexOf(folder) < output.indexOf('Removed'), output);
  assert.match(output, /3 projects.*MB/);
  assert.ok(!fs.existsSync(folder));
  remove(env);
  assert.deepEqual(snapshot(env.AGENTTALES_HOME), own);
  assert.deepEqual(snapshot(dir), before);
});

test('a project changed after a crash survives whole, even beside a link and extra files', async t => {
  const { tmp, env } = scratch(t);
  const demo = await start(t, env);
  await demo.stop('SIGKILL');
  const dir = path.join(tmp, fs.readdirSync(tmp)[0]), projects = path.join(dir, 'projects');
  const ridge = path.join(projects, 'ridgeline');
  fs.appendFileSync(path.join(ridge, 'agenttales.json'), '\n');
  const before = snapshot(ridge);
  fs.writeFileSync(path.join(dir, 'letter'), 'keep');
  if (process.platform !== 'win32') fs.symlinkSync(ridge, path.join(projects, 'stockwell/link'));
  const result = remove(env);
  assert.match(result, /Kept .*ridgeline/);
  assert.deepEqual(snapshot(ridge), before);
  assert.ok(!fs.existsSync(path.join(projects, 'switchover')));
  assert.ok(!fs.existsSync(path.join(dir, 'home')));
  assert.ok(!fs.existsSync(path.join(dir, mark)));
  assert.equal(fs.readFileSync(path.join(dir, 'letter'), 'utf8'), 'keep');
  if (process.platform !== 'win32') assert.equal(fs.readlinkSync(path.join(projects, 'stockwell/link')), ridge);
  const kept = snapshot(tmp);
  remove(env);
  assert.deepEqual(snapshot(tmp), kept);
});

test('a replaced projects directory cannot turn cleanup into a walk through a link', {skip:process.platform === 'win32'}, async t => {
  const { dir, tmp, env } = scratch(t);
  const demo = await start(t, env);
  await demo.stop('SIGKILL');
  const folder = path.join(tmp, fs.readdirSync(tmp)[0]);
  const project = path.join(folder, 'projects'), real = path.join(dir, 'real');
  fs.renameSync(project, real);
  fs.symlinkSync(real, project);
  const before = snapshot(real);
  assert.match(remove(env), /Kept .*projects/);
  assert.deepEqual(snapshot(real), before);
});

test('demo removal is in help, Try it, commands, features and the landing answer', t => {
  const { env } = scratch(t);
  const read = file => fs.readFileSync(file, 'utf8');
  const readme = read('README.md');
  for (const source of [local(env, '--help').out, readme.split('## Try it')[1].split('##')[0],
    readme.split('## Commands')[1].split('##')[0], read('site/features.html').split('id="open"')[1].split('</article>')[0],
    read('site/index.html').split('how do I remove it?')[1].split('</details>')[0]])
    assert.match(source, /agenttales demo --remove/);
});

test('only the command demo shows how to stop and copy the cleanup command', async t => {
  const { env } = scratch(t);
  const demo = await start(t, env);
  try {
    const projects = (await (await fetch(demo.url + '/api/projects')).json()).projects;
    const command = projects[0].madeUp?.command;
    assert.match(demo.output(), /made up/i);
    assert.match(command, / demo --remove$/);
    assert.ok(demo.output().includes(command));
    let browser;
    try { browser = await chrome(); }
    catch (e) { if (e.code === 'NO_CHROME') return t.skip(e.message); throw e; }
    t.after(() => browser.close());
    for (const slug of ['', ...projects.map(p => p.slug)]) {
      for (const dark of [false, true]) {
        const p = await browser.open(demo.url + (slug ? '/p/' + slug : '/'), { width:375, dark });
        try {
          await p.until("document.querySelector('#live')?.textContent.startsWith('Up to date')");
          const bar = await p.eval(`(() => {
            const line = document.querySelector('#made-up');
            const rgb = c => c.match(/[0-9]+/g).map(Number);
            const style = getComputedStyle(line), button = line.querySelector('button');
            return { words:line.innerText, width:document.documentElement.scrollWidth, height:button.offsetHeight,
              colours:[line, button, line.querySelector('code')].map(el => {
                const css = getComputedStyle(el);
                return [rgb(css.color), rgb(css.backgroundColor === 'rgba(0, 0, 0, 0)' ? style.backgroundColor : css.backgroundColor)];
              }) };
          })()`);
          assert.equal(bar.width,375);
          assert.match(bar.words,/made up.*Ctrl\+C/s);
          assert.ok(bar.height >= 44);
          for (const [fg,bg] of bar.colours) assert.ok(ratio(fg,bg) >= 4.5);
          await p.eval(`Object.defineProperty(navigator,'clipboard',{value:{writeText: async s => {window.copied=s;}}});
            document.querySelector('#made-up button').click()`);
          assert.equal(await p.eval('window.copied'),command);
          await p.eval(`navigator.clipboard.writeText = async () => {throw Error('no')};
            document.querySelector('#made-up button').click()`);
          assert.equal(await p.eval('getSelection().toString()'),command);
          assert.match(await p.eval("document.querySelector('#made-up').innerText"), /Selected/);
          if (slug === 'stockwell') {
            assert.equal(await p.eval("document.querySelector('.act a').hash"), '#made-up');
            await p.eval("document.querySelector('.act a').click()");
            assert.match(await p.eval("document.querySelector('#made-up').innerText"), /example link/i);
          }
          assert.deepEqual(p.errors, []);
        } finally { await p.close(); }
      }
    }
  } finally { await demo.stop('SIGTERM'); }
});

test('cleanup preserves unrelated material added inside the evidence cache', async t => {
  const { tmp, env } = scratch(t);
  const demo = await start(t, env);
  await demo.stop('SIGKILL');
  const folder = path.join(tmp, fs.readdirSync(tmp)[0]);
  const other = path.join(folder, 'home/shipped/mine');
  fs.mkdirSync(other, { recursive:true });
  fs.writeFileSync(path.join(other, 'letter'), 'only copy');
  remove(env);
  assert.equal(fs.readFileSync(path.join(other, 'letter'), 'utf8'), 'only copy');
});

test('changing a demo board updates the running page and Ctrl+C keeps the edit', {skip:process.platform === 'win32'}, async t => {
  const { tmp, env } = scratch(t);
  const demo = await start(t, env);
  const folder = path.join(tmp, fs.readdirSync(tmp)[0]);
  const file = path.join(folder, 'projects/ridgeline/agenttales.json');
  const data = JSON.parse(fs.readFileSync(file));
  data.cards[0].title = 'My own offline map';
  fs.writeFileSync(file, JSON.stringify(data));
  const signal = AbortSignal.timeout(15000);
  for (;;) {
    const page = await (await fetch(demo.url + '/api/projects/ridgeline', { signal })).json();
    if (page.cards[0].title === data.cards[0].title) break;
    await wait(100, null, { signal });
  }
  assert.deepEqual(await demo.stop('SIGINT'), [0, null]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), data);
  assert.match(demo.output(), /Kept .*ridgeline/);
});

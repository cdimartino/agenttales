import assert from 'node:assert/strict';
import { execSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { boards, boardFor, findProjects, short } from '../src/boards/index.js';
import { demoFolders } from '../src/commands/demo.js';
import { configFile, loadConfig, saveConfig } from '../src/config.js';
import { serve } from '../src/server.js';
import { save } from '../src/shipped.js';
import { Watch } from '../src/watch.js';
import { chrome } from '../tools/look.js';
import { cli, kangentic, room } from './help.js';

function folder(root, name) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

test('Backlog.md finds custom and config-only folders and stays inside the project', t => {
  const d = room(t), project = folder(d, 'boats'), config = path.join(project, 'backlog.config.yml');
  const board = folder(project, 'my tasks');
  fs.writeFileSync(path.join(board, 'config.yml'), 'project_name: Boats');
  fs.writeFileSync(config, 'backlog_directory: "my tasks"');
  assert.equal(boardFor(project)?.id, 'backlog');
  assert.deepEqual(boardFor(project).read({ path: project }).cards, []);
  folder(d, 'outside/tasks');
  if (process.platform !== 'win32') fs.symlinkSync(path.join(d, 'outside'), path.join(project, 'link'));
  for (const target of ['../outside', path.join(d, 'outside'), 'link']) {
    fs.writeFileSync(config, 'backlog_directory: ' + target);
    assert.equal(boardFor(project), null);
  }
  fs.renameSync(board, path.join(project, 'backlog'));
  assert.equal(boardFor(project)?.id, 'backlog');
});

test('every installed tool has directions, even with no first-run hooks', async t => {
  const dir = room(t);
  boards.push({ name: 'Slate', detects: () => false }, { name: 'Quartz' });
  t.after(() => boards.splice(-2));
  const { looked, lines, short, me } = await import('../src/first-run.js');
  const info = looked({ folders: [dir] });
  for (const b of boards) assert.ok(info.tools.find(x => x.name === b.name)?.start);
  assert.ok(lines(info).includes(me() + ' add'));
  assert.match(lines(info), /Quartz projects appear by themselves/);
  assert.ok(lines(info).includes(short(dir)));
  assert.equal(info.tools.find(x => x.name === 'Kangentic').places[0].there, false);
});

function file(d, name, cards = [], about = '') {
  const f = folder(d, name);
  fs.writeFileSync(path.join(f, 'agenttales.json'), JSON.stringify({ name, cards, about }));
  return f;
}

const names = ['Lamp Shop', 'Café', 'Boats', 'Orchard', 'Quiet', 'Broken'];
function six(d) {
  kangentic(d).db.close();
  const cafe = folder(d, 'Café');
  folder(cafe, 'backlog/tasks');
  fs.writeFileSync(path.join(cafe, 'backlog/tasks/1.md'), '---\nid: 1\ntitle: Tea\nstatus: To Do\n---\n');
  const boats = file(d, 'Boats', [{ id: 1, title: 'Dock', state: 'done', finishedAt: '2099-05-10' }], 'Sailing');
  const quiet = file(d, 'Quiet');
  saveConfig({ folders: [cafe, boats, file(d, 'Orchard'), quiet, file(d, 'Broken', [{}])],
    projects: { ['file:' + quiet]: { hidden: true } } });
}

async function site(t) {
  const w = new Watch();
  await w.find();
  for (const s of w.state.values()) w.read(s);
  const server = await serve(w, { port: 0, readOnly: true });
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { w, base: 'http://127.0.0.1:' + server.address().port };
}

test('the first page receives all six names exactly once, without private paths', async t => {
  const d = room(t);
  six(d);
  const { base } = await site(t);
  const data = await (await fetch(base + '/api/projects')).json();
  assert.deepEqual([...data.projects, ...(data.left || [])].map(p => p.name).sort(), names.slice().sort());
  assert.ok(!JSON.stringify(data).includes(d));
  assert.equal(data.left[0].why, 'hidden');
  assert.ok(data.projects.find(p => p.name === 'Broken').problem);
  assert.equal(data.projects.find(p => p.name === 'Orchard').total, 0);
  const page = await (await fetch(base + '/api/projects/boats')).json();
  assert.equal(page.others.length, 4);
  assert.ok(page.others.find(x => x.slug === 'lamp-shop').waiting);
});

test('every found project and every accepted folder is named, even when hidden or away', async t => {
  const d = room(t);
  six(d);
  const c = loadConfig(), lost = folder(d, 'Missing');
  c.folders.push(lost);
  boards.push({ id: 'extra', name: 'Extra', detects: f => f === lost,
    find: () => [{ key: 'extra:a', path: null, name: 'Far', away: 'Open the tool' }] });
  t.after(() => boards.pop());
  const { projects, left = [] } = await findProjects(c);
  const known = [...projects, ...left];
  for (const b of boards) {
    const found = await b.find(c);
    for (const p of found) assert.ok(known.some(x => x.name === p.name && (x.board.name || x.board) === b.name), p.name);
    for (const f of c.folders.filter(f => b.detects?.(f)))
      assert.ok(found.some(p => p.path === f) || left.some(x => x.board === b.name && x.source.path === f && x.where === short(f)), f);
  }
  assert.equal(left.find(x => x.name === 'Far').why, 'away');
});

test('missing folders, duplicate paths, throwing detection and shared names', async t => {
  const d = room(t), a = file(d, 'Rivers'), b = file(d, 'Brook'), gone = path.join(d, 'Lost');
  const folders = [b, a, gone, folder(d, 'Empty'), a];
  if (process.platform !== 'win32') {
    fs.symlinkSync(a, path.join(d, 'link'));
    folders.push(path.join(d, 'link'));
  }
  boards.push({ id: 'odd', name: 'Odd', find: () => [], detects() { throw Error('Oops'); } });
  t.after(() => boards.pop());
  const { projects, left } = await findProjects({ folders, projects: { ['file:' + b]: { hidden: true, name: 'Rivers' } } });
  assert.deepEqual(projects.map(x => x.slug), ['rivers']);
  assert.deepEqual(left.map(x => x.slug).sort(), ['empty', 'lost', 'rivers-2']);
  assert.match(left.find(x => x.name === 'Lost').reason, /folder/i);
});

test('a missing database is named and a damaged index or settings keeps known projects', async t => {
  const d = room(t), w = new Watch();
  kangentic(d).db.close();
  await w.find();
  const index = path.join(d, 'kangentic/index.db'), good = fs.readFileSync(index);
  fs.writeFileSync(index, 'bad');
  await w.find();
  assert.ok(w.state.has('lamp-shop'));
  assert.match(w.problems[0].problem, /damaged/);
  const cold = new Watch();
  await cold.find();
  assert.equal(cold.problems[0].board, 'Kangentic');
  fs.writeFileSync(index, good);
  fs.unlinkSync(path.join(d, 'kangentic/projects/p1.db'));
  await w.find();
  assert.equal(w.left[0].name, 'Lamp Shop');
  assert.equal(w.left[0].why, 'away');
  saveConfig({});
  fs.writeFileSync(configFile(), '{');
  await w.find();
  assert.equal(w.left[0].name, 'Lamp Shop');
  assert.equal(w.problems[0].board, 'Settings');
  assert.ok(!JSON.stringify(w.problems).includes(d));
});

test('latest change compares instants and ignores bad dates, leaving last alone', () => {
  const cards = [{ finishedAt: '2026-01-01', startedAt: 'oops' }, { startedAt: '2026-01-02T10:00:00-05:00',
    waiting: { since: '2026-01-02T12:00:00Z' } }];
  const s = new Watch().summary({ project: { board: {} }, board: { cards } });
  assert.equal(s.last, '2026-01-01');
  assert.equal(s.changed, '2026-01-02T15:00:00.000Z');
});

test('hide and restore every kind by name and folder, forget only an added folder', t => {
  const d = room(t);
  six(d);
  const status = () => JSON.parse(cli(['status', '--json']).out);
  for (const [slug, folder] of [['lamp-shop', 'repo'], ['cafe', 'Café'], ['boats', 'Boats']]) {
    for (const target of [slug, path.join(d, folder)]) {
      assert.equal(cli(['remove', slug]).code, 0);
      assert.ok(status().left?.some(x => x.slug === slug), slug);
      assert.match(cli(['status']).out, new RegExp('add ' + slug));
      assert.equal(cli(['add', target]).code, 0);
      assert.ok(status().projects.some(x => x.slug === slug));
    }
    cli(['remove', slug]);
    cli(['remove', slug]);
    assert.equal(status().left.some(x => x.slug === slug), slug === 'lamp-shop');
  }
  assert.match(cli(['add', path.join(d, 'Café/backlog')]).out, /Café/);
  saveConfig({ folders: [path.join(d, 'Gone')] });
  assert.equal(cli(['remove', 'gone']).code, 0);
  assert.deepEqual(loadConfig().folders, []);
});

test('a clone’s printed command runs as written, including spaces', { skip: process.platform === 'win32' }, t => {
  const dir = room(t), copy = folder(dir, 'local copy'), project = file(dir, 'New project');
  for (const part of ['bin', 'src', 'web', 'package.json'])
    fs.cpSync(path.join(import.meta.dirname, '..', part), path.join(copy, part), { recursive: true });
  const env = { ...process.env, PATH: path.dirname(process.execPath) };
  const opts = { cwd: project, env, encoding: 'utf8' };
  const text = execSync('node "' + path.join(copy, 'bin/agenttales.js') + '" status', opts);
  const command = text.match(/node "[^"]*local copy[^"]*" add/)?.[0];
  assert.ok(command, text);
  assert.match(execSync(command, opts), /Watching New project/);
});

test('damaged settings give directions and status reports tool errors', t => {
  const d = room(t);
  fs.writeFileSync(path.join(folder(d, 'kangentic'), 'index.db'), 'bad database');
  const x = cli(['status']);
  assert.equal(x.code, 1);
  assert.match(x.out, /Kangentic.*damaged/);
  saveConfig({});
  fs.writeFileSync(configFile(), '{');
  for (const args of [['--no-open', '--port', '0'], ['status']])
    assert.match(cli(args, { timeout: 3000 }).out, /config.json.*move.*doctor/);
});

async function browserFor(t, optional = false) {
  try {
    const browser = await chrome();
    t.after(() => browser.close());
    return browser;
  } catch (e) {
    if (e.code !== 'NO_CHROME') throw e;
    if (!optional) t.skip(e.message);
  }
}

test('Chrome: six boards, search and sort survive updates without replacing unchanged rows', async t => {
  const browser = await browserFor(t);
  if (!browser) return;
  const d = room(t);
  six(d);
  const { w, base } = await site(t);
  const p = await browser.open(base, { width: 375 });
  await p.until("document.querySelector('#projects h2')");
  const rows = () => p.eval("[...document.querySelectorAll('#projects li:not([hidden]) h3')].map(h=>h.textContent)");
  assert.deepEqual((await rows()).sort(), names.slice().sort());
  assert.deepEqual((await rows()).slice(0, 2), ['Lamp Shop', 'Broken']);
  const click = css => p.eval(`document.querySelector('${css}').click()`);
  await p.eval(`document.querySelector('.projects a').append(Object.assign(document.createElement('span'), {className:'sample'}))`);
  await click('[data-sort=name]');
  assert.deepEqual(await rows(), ['Boats', 'Broken', 'Café', 'Lamp Shop', 'Orchard', 'Quiet']);
  await click('[data-sort=changed]');
  assert.equal((await rows())[0], 'Boats');
  await click('[data-sort=needs]');
  assert.equal((await rows())[0], 'Lamp Shop');
  const search = async text => {
    await p.eval("document.querySelector('#projects input').select()");
    await p.type(text);
    return rows();
  };
  assert.deepEqual(await search('cafe'), ['Café']);
  await p.eval("import('/app.js').then(m=>m.tick())");
  assert.equal(await p.eval('document.activeElement.value'), 'cafe');
  assert.deepEqual(await search('quiet'), ['Quiet']);
  assert.deepEqual(await search('SAILING'), ['Boats']);
  assert.deepEqual(await search('backlog'), ['Café']);
  assert.deepEqual(await search('zzz'), []);
  await click('#projects .reset');
  assert.equal((await rows()).length, 6);
  assert.ok(await p.eval("!!document.querySelector('.projects a .sample')"));
  const hostile = '<img src=x>' + 'x'.repeat(60);
  w.state.get('boats').project.name = hostile;
  await p.eval("import('/app.js').then(m=>m.tick())");
  assert.ok((await rows()).includes(hostile));
  assert.ok(await p.eval("!document.querySelector('#projects img') && document.documentElement.scrollWidth <= 375"));
  await click('a[href="/p/boats"]');
  await p.until("document.querySelector('#others a')");
  assert.equal(await p.eval("document.querySelector('#crumb a').textContent"), 'All boards');
  await click('#others a[href="/p/cafe"]');
  await p.until("document.title.startsWith('Café')");
  assert.deepEqual(p.errors, []);
});

test('only suggest the skill after looking, until one result is saved, never in the demo', async t => {
  const d = room(t), w = new Watch();
  const dir = file(d, 'Notes', [{ id: '1', state: 'done', summary: 'From the board' }, { id: '2', state: 'done' }]);
  saveConfig({ folders: [dir] });
  await w.find();
  const s = w.state.get('notes');
  w.read(s);
  assert.ok(w.page(s).looking);
  assert.ok(!w.page(s).nudge);
  await w.ship();
  assert.equal(w.page(s).nudge, true);
  assert.match(w.page(s).skill, /show-what-shipped$/);
  save(s.project.key, '2', { at: new Date().toISOString(), text: 'Saved', media: [] });
  assert.ok(!w.page(s).nudge);
  assert.ok(!w.page(s).skill);
  await w.find({ projects: {}, folders: demoFolders(d) });
  for (const state of w.state.values()) w.read(state);
  await w.ship();
  for (const state of w.state.values()) assert.ok(!w.page(state).nudge, state.project.name);
});

test('Chrome: empty page and a single dismissible suggestion, even without storage', async t => {
  const browser = await browserFor(t);
  if (!browser) return;
  const d = room(t), { base, w } = await site(t);
  const p = await browser.open(base, { width: 375, dark: true });
  await p.until("document.querySelector('.empty')");
  const text = await p.eval("document.querySelector('.empty').innerText");
  for (const word of ['Kangentic', 'Backlog.md', 'agenttales.json', 'demo', 'not found', 'seconds']) assert.ok(text.includes(word), text);
  const cards = [{ id: '1', title: 'A', state: 'done' }, { id: '2', title: 'B', state: 'todo' }];
  saveConfig({ folders: [file(d, 'Blue', cards), file(d, 'Red', cards)] });
  await w.find();
  for (const s of w.state.values()) w.read(s);
  await w.ship();
  await p.eval("location.href='/p/blue'");
  await p.until("document.querySelector('#nudge button')");
  await p.eval("document.querySelector('#nudge button').click()");
  assert.equal(await p.eval('document.activeElement.tagName'), 'H2');
  for (const url of ['/p/blue', '/p/red']) {
    await p.eval(`location.href='${url}'`);
    await p.until(`location.pathname==='${url}' && document.querySelector('#next h2') && performance.getEntriesByType('navigation')[0].name.endsWith('${url}')`);
    assert.ok(await p.eval("!document.querySelector('#nudge button')"));
  }
  const q = await browser.open(base + '/p/blue');
  await q.until("document.querySelector('#nudge button')");
  await q.eval("Object.defineProperty(window, 'localStorage', {get(){throw Error()}}); document.querySelector('#nudge button').click()");
  await q.eval("import('/app.js').then(m=>m.tick())");
  assert.ok(await q.eval("!document.querySelector('#nudge button')"));
  assert.deepEqual([...p.errors, ...q.errors], []);
});

async function freePort() {
  const s = net.createServer();
  await new Promise((ok, no) => s.once('error', no).listen(0, '127.0.0.1', ok));
  const port = s.address().port;
  await new Promise(done => s.close(done));
  return port;
}

function privateHome(root, word, port) {
  const dir = folder(root, word), home = folder(dir, 'home');
  const card = { id: word + 'id', title: word + 'title', step: word + 'step', group: word + 'group',
    summary: word + 'summary', waiting: { text: word + 'question', choices: [word + 'choice'] },
    links: [{ label: word, url: 'https://example.test/' + word }], state: 'doing' };
  const hidden = file(dir, word + 'hidden');
  const folders = [file(dir, word + 'name', [card], word + 'about'), hidden, path.join(dir, word + 'missing'),
    file(dir, word + 'broken', [{ id: word + 'secret', state: word }])];
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ folders, port, projects: { ['file:' + hidden]: { hidden: true } } }));
  for (const item of ['src', 'bin', 'web', 'package.json'])
    fs.cpSync(path.join(import.meta.dirname, '..', item), path.join(dir, item), { recursive: true });
  fs.writeFileSync(path.join(dir, 'src/boards', word + '.js'), `
    export default { id: '${word}', name: '${word} Ltd', stamp(){}, read(){},
      find(){ throw Object.assign(Error('${word} message'), {code:'${word.toUpperCase()}'}) } };`);
  return spawnSync(process.execPath, [path.join(dir, 'bin/agenttales.js'), 'doctor', '--report'], {
    encoding: 'utf8', env: { ...process.env, HOME: dir, USERPROFILE: dir, AGENTTALES_HOME: home, KANGENTIC_DATA_DIR: dir } });
}

test('a pasteable report excludes telling names, custom tools and board errors', async t => {
  const r = privateHome(room(t), 'tellingsparrow', await freePort());
  assert.doesNotMatch(r.stdout + r.stderr, /tellingsparrow|example\.test/i);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /Read it before you paste it/);
  assert.match(r.stdout, /a board of your own/);
  assert.match(r.stdout, /file.*shown 2.*hidden 1.*missing 0.*broken 1.*doing 1/);
  assert.match(r.stdout, /invalid card state/);
  assert.doesNotMatch(r.stdout, /[/\\]/);
});

test('reports for twin homes with different words are byte-identical', async t => {
  const d = room(t), port = await freePort();
  const a = privateHome(d, 'petrel', port), b = privateHome(d, 'purpleheron', port);
  assert.equal(a.stdout, b.stdout);
  assert.ok(a.stdout.length > 100);
});

test('doctor explains a damaged config and continues, distinguishing an occupied port', async t => {
  const d = room(t);
  kangentic(d).db.close();
  saveConfig({ port: await freePort() });
  assert.match(cli(['doctor']).out, /OK: Port .*free/);
  const s = net.createServer(socket => socket.destroy());
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  t.after(() => s.close());
  saveConfig({ port: s.address().port });
  const occupied = cli(['doctor']);
  assert.equal(occupied.code, 1);
  assert.match(occupied.out, /Problem: Port .*\n  Next:/);
  fs.writeFileSync(configFile(), '{');
  const result = cli(['doctor', '--port', String(await freePort())]);
  assert.equal(result.code, 1);
  assert.match(result.out, /Problem: Settings.*\n  Next:.*move/);
  assert.match(result.out, /OK: Lamp Shop/);
});

test('doctor gives recovery directions when config.json is a directory', t => {
  room(t);
  fs.mkdirSync(configFile(), { recursive: true });
  const result = cli(['doctor', '--port', '0']);
  assert.match(result.out, /Problem: Settings.*config\.json.*\n  Next:.*move/);
  assert.equal(result.code, 1);
  assert.match(cli(['doctor', '--port', '0', '--report']).out, /Settings damaged/);
});

test('a damaged index gives a fixed problem kind and a SQLite code in the report', async t => {
  const d = room(t);
  fs.writeFileSync(path.join(folder(d, 'kangentic'), 'index.db'), 'secret text');
  saveConfig({ port: await freePort() });
  assert.match(cli(['doctor', '--report']).out, /damaged database.*ERR_SQLITE_ERROR/);
});

test('a fresh home uses default locations and the running page notices add', async t => {
  const browser = await browserFor(t, true);
  for (const kind of ['none', 'Kangentic', 'Backlog.md', 'file', 'broken']) await t.test(kind, async t => {
    const d = room(t), env = { ...process.env, HOME: d, USERPROFILE: d, APPDATA: d, XDG_CONFIG_HOME: d };
    delete env.AGENTTALES_HOME;
    delete env.KANGENTIC_DATA_DIR;
    const project = path.join(d, 'Harbour');
    if (kind === 'Kangentic') {
      kangentic(d).db.close();
      if (process.platform === 'darwin')
        fs.renameSync(path.join(d, 'kangentic'), path.join(folder(d, 'Library/Application Support'), 'Kangentic'));
    } else if (kind === 'Backlog.md') folder(project, 'backlog/tasks');
    else if (kind !== 'none') file(d, 'Harbour', kind === 'broken' ? [{}] : []);
    const child = spawn(process.execPath, [path.resolve(import.meta.dirname, '../bin/agenttales.js'), '--no-open', '--port', '0'],
      { env, timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] });
    const closed = once(child, 'close');
    let text = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', b => { text += b; });
    try {
      const until = async check => {
        const end = Date.now() + 15000;
        while (!await check()) {
          assert.ok(Date.now() < end && child.exitCode === null, text);
          await wait(100);
        }
      };
      await until(() => /Press Ctrl/.test(text) && (kind === 'Kangentic' || text.includes(' demo')));
      const base = 'http://127.0.0.1:' + /localhost:(\d+)/.exec(text)[1];
      const api = async () => (await fetch(base + '/api/projects')).json();
      const p = await browser?.open(base);
      const name = kind === 'Kangentic' ? 'Lamp Shop' : 'Harbour';
      if (kind !== 'Kangentic') {
        for (const word of ['Kangentic', 'Backlog.md', 'agenttales.json', 'not found', ' add']) assert.ok(text.includes(word), text);
        const data = await api();
        assert.equal(data.projects.length, 0);
        for (const x of data.looked.tools.flatMap(b => b.places)) assert.ok(x.where.startsWith('~'), x.where);
        await p?.until("document.querySelector('.empty')");
        if (kind === 'none') return;
        assert.equal(cli(['add'], { env, cwd: project }).code, 0);
      }
      await until(async () => (await api()).projects.some(x => x.name === name));
      if (kind === 'Kangentic') {
        // Let the first Git scan release the fixture before Windows kills the server.
        const { slug } = (await api()).projects.find(x => x.name === name);
        await until(async () => (await (await fetch(base + '/api/projects/' + slug)).json()).looking === null);
      }
      const result = cli(['status'], { env });
      assert.ok(result.out.includes(name), result.out);
      assert.equal(result.code, kind === 'broken' ? 1 : 0);
      assert.equal(!!(await api()).projects[0].problem, kind === 'broken');
      await p?.until(`document.querySelector('#projects h3')?.textContent === '${name}'`, 12000);
      if (p) assert.deepEqual(p.errors, []);
    } finally {
      child.kill('SIGINT');
      await closed;
    }
  });
});

test('Chrome: unreadable cards never look like zero work, and hidden boards are found', async t => {
  const browser = await browserFor(t);
  if (!browser) return;
  const d = room(t), f = file(d, 'Bridges', [{}]);
  saveConfig({ folders: [f] });
  const { w, base } = await site(t);
  const p = await browser.open(base);
  await p.until("document.querySelector('.failed')");
  assert.doesNotMatch(await p.eval('document.querySelector("header").innerText'), /Up to date|Nothing is waiting|0 finished/);
  assert.equal(await p.eval("document.querySelector('#score').innerText"), '');
  saveConfig({ folders: [f], projects: { ['file:' + f]: { hidden: true } } });
  await w.find();
  await p.eval("import('/app.js').then(m=>m.tick())");
  const text = await p.eval("document.body.innerText");
  assert.doesNotMatch(text, /No boards were found/);
  assert.match(text, /add bridges/);
  assert.match(text, /in its folder/i);
  assert.deepEqual(p.errors, []);
});

test('two hidden boards with one name can be restored individually with the address shown', t => {
  const d = room(t), a = file(d, 'River'), b = file(d, 'Spring');
  saveConfig({ folders: [a, b], projects: { ['file:' + a]: { hidden: true, name: 'brook' },
    ['file:' + b]: { hidden: true, name: 'brook' } } });
  assert.equal(cli(['add', 'brook']).code, 0);
  assert.equal(JSON.parse(cli(['status', '--json']).out).projects.length, 1);
  assert.equal(cli(['add', 'brook-2']).code, 0);
});

test('doctor recognizes the running dashboard and reports no port number in issue text', async t => {
  room(t);
  const { base } = await site(t);
  const port = new URL(base).port;
  const child = spawn(process.execPath, [path.resolve(import.meta.dirname, '../bin/agenttales.js'), 'doctor', '--report', '--port', port]);
  let report = '';
  child.stdout.on('data', b => { report += b; });
  const [code] = await once(child, 'close');
  assert.equal(code, 0);
  assert.ok(!report.includes(':' + port));
  assert.match(report, /port running AgentTales/);
});

test('Backlog.md follows conventional folder links to shared tasks', t => {
  const d = room(t), shared = folder(d, 'shared');
  fs.writeFileSync(path.join(folder(shared, 'tasks'), '1.md'), '---\nid: 1\ntitle: Reeds\nstatus: To Do\n---\n');
  const pond = folder(d, 'Pond'), lake = folder(d, 'Lake');
  fs.symlinkSync(shared, path.join(pond, 'backlog'), 'junction');
  fs.symlinkSync(shared, path.join(lake, '.backlog'), 'junction');
  saveConfig({ folders: [pond] });
  assert.match(cli(['status']).out, /Pond: 0 of 1 done/);
  assert.equal(cli(['add', lake]).code, 0);
  assert.match(cli(['status']).out, /Lake: 0 of 1 done/);
});

test('add docs restores the hidden address beside an empty docs folder, but a board folder wins', t => {
  const d = room(t), cwd = folder(d, 'clone'), docs = file(d, 'Docs');
  folder(cwd, 'docs');
  saveConfig({ folders: [docs], projects: { ['file:' + docs]: { hidden: true } } });
  const status = () => JSON.parse(cli(['status', '--json']).out);
  const result = cli(['add', 'docs'], { cwd });
  assert.equal(result.code, 0, result.out);
  assert.deepEqual(status().projects.map(p => p.name), ['Docs']);
  assert.deepEqual(loadConfig().folders, [docs]);
  assert.equal(cli(['remove', 'docs']).code, 0);
  file(cwd, 'docs');
  assert.equal(cli(['add', 'docs'], { cwd }).code, 0);
  assert.deepEqual(status().projects.map(p => p.name), ['docs']);
  assert.deepEqual(status().left.map(p => p.name), ['Docs']);
});

test('add boats beside Boats restores one board on a case-insensitive file system', t => {
  const d = room(t), boats = file(d, 'Boats');
  if (!fs.existsSync(path.join(d, 'boats'))) return t.skip('Case-sensitive file system');
  assert.equal(cli(['add', boats]).code, 0);
  assert.equal(cli(['remove', 'boats']).code, 0);
  const result = cli(['add', 'boats'], { cwd: d });
  assert.equal(result.code, 0, result.out);
  const { projects, left } = JSON.parse(cli(['status', '--json']).out);
  assert.deepEqual(projects.map(p => p.name), ['Boats']);
  assert.deepEqual(left, []);
  assert.deepEqual(loadConfig().folders, [boats]);
});

test('one add shows a hidden board forgotten while its folder was missing', t => {
  const d = room(t), boats = file(d, 'Boats'), away = path.join(d, 'away');
  saveConfig({ folders: [boats] });
  assert.equal(cli(['remove', 'boats']).code, 0);
  fs.renameSync(boats, away);
  assert.equal(cli(['remove', 'boats']).code, 0);
  assert.deepEqual(loadConfig().folders, []);
  fs.renameSync(away, boats);
  assert.equal(cli(['add'], { cwd: boats }).code, 0);
  const { projects, left } = JSON.parse(cli(['status', '--json']).out);
  assert.deepEqual(projects.map(p => p.name), ['Boats']);
  assert.deepEqual(left, []);
});

test('remove only forgets a folder that was added, even if the tool also detects folders', async t => {
  const d = room(t);
  const { run } = await import('../src/commands/remove.js');
  const messages = [];
  t.mock.method(process.stdout, 'write', text => { messages.push(text); return true; });
  const auto = { id: 'atlas', name: 'Atlas', detects: () => true, find: () => [
    { key: 'atlas:one', name: 'Cloud', path: null }, { key: 'atlas:two', name: 'Local', path: d },
  ] };
  boards.push(auto);
  t.after(() => boards.pop());
  for (const name of ['cloud', 'local']) {
    await run({}, [name]);
    await run({}, [name]);
  }
  const { projects, left } = await findProjects(loadConfig());
  assert.deepEqual(projects, []);
  assert.deepEqual(left.map(x => x.name), ['Cloud', 'Local']);
  assert.doesNotMatch(messages.join(''), /forget/i);
});

test('rediscovering Backlog.md keeps the last good cards when tasks vanishes', async t => {
  const d = room(t), project = folder(d, 'Pond'), tasks = folder(project, 'backlog/tasks');
  fs.writeFileSync(path.join(project, 'backlog/config.yml'), 'project_name: Pond');
  fs.writeFileSync(path.join(tasks, '1.md'), '---\nid: 1\ntitle: Reeds\nstatus: To Do\n---\n');
  saveConfig({ folders: [project] });
  const w = new Watch();
  async function refresh() {
    await w.find();
    const s = w.state.get('pond');
    w.read(s);
    return w.summary(s);
  }
  assert.equal((await refresh()).total, 1);
  fs.renameSync(tasks, tasks + '-away');
  const missing = await refresh();
  assert.match(missing.problem || '', /tasks folder/);
  assert.equal(missing.total, 1);
  fs.renameSync(tasks + '-away', tasks);
  assert.equal((await refresh()).problem, null);
});

test('Chrome: a changed board keeps keyboard focus and date-only card dates', async t => {
  const browser = await browserFor(t);
  if (!browser) return;
  const d = room(t), f = file(d, 'Notes', [{ title: 'Index', state: 'done', finishedAt: '2026-12-20' }]);
  saveConfig({ folders: [f] });
  const { w, base } = await site(t);
  const p = await browser.open(base);
  await p.until("document.querySelector('.projects a')");
  await p.eval("document.querySelector('.projects a').focus()");
  const state = w.state.get('notes');
  state.project.about = 'New description';
  await p.eval("import('/app.js').then(m => m.tick())");
  assert.equal(await p.eval("document.activeElement === document.querySelector('.projects a')"), true);
  assert.equal(w.summary(state).changed, '2026-12-20');
  const expected = await p.eval("import('/page.js').then(m => m.day('2026-12-20T12:00:00'))");
  assert.ok((await p.eval("document.querySelector('.projects small').textContent")).includes(expected));
  assert.deepEqual(p.errors, []);
});

test('npx hints follow the installation source', async t => {
  const { me } = await import('../src/first-run.js');
  const { links } = await import('../tools/links.js');
  const cache = folder(room(t), '_npx/hash');
  const github = 'npx --allow-git=root github:' + new URL(links().github).pathname.slice(1);
  const original = process.argv[1];
  t.after(() => { process.argv[1] = original; });
  process.argv[1] = path.join(cache, 'node_modules/.bin/agenttales');
  assert.equal(me(), 'npx agenttales');
  for (const [agenttales, expected] of [
    ['github:example/repo', github], ['git+https://example.org/repo.git', github],
    ['^0.1.0', 'npx agenttales'], ['file:package.tgz', 'npx agenttales'],
  ]) {
    fs.writeFileSync(path.join(cache, 'package.json'), JSON.stringify({ dependencies: { agenttales } }));
    assert.equal(me(), expected);
  }
});

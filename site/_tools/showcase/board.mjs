// One isolated home per capture process. Set both paths before loading app modules.
import assert from 'node:assert/strict';
import os from 'node:os';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { kangentic } from '../../../test/help.js';
import { browser } from '../browser.js';

import { examples as projects, setUp } from '../../../src/demo.js';
export { projects };
export const names = ['ridgeline', 'stockwell', 'switchover'];
export const root = path.resolve(import.meta.dirname, '../../..');
export const dest = process.env.PICTURE_ROOT || root;
export const out = path.join(dest, 'site/pictures');
const privateWords = [root, os.homedir(), '/private/', 'build/scratch', '/Users/', '/home/'];
export function checkText(text) {
  const words = text.split(/[^\w.-]+/);
  if (privateWords.some(word => text.includes(word)) || words.includes(os.userInfo().username))
    throw Error('Refusing to photograph private text');
}

export async function receiver(calls, database) {
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const { method, params, id } = JSON.parse(raw);
    let result = method === 'initialize' ? { serverInfo: { name: 'kangentic' } } : {};
    if (method === 'tools/call') {
      const tool = params.name.replace(/^kangentic_/, ''), args = params.arguments;
      if (!(tool === 'resume_task' && args.taskId === 'c11' ||
          tool === 'create_task' && args.column === 'Backlog')) return res.writeHead(403).end();
      if (tool === 'create_task') database().prepare('insert into backlog_tasks values(?,?)').run('note', args.description);
      else database().prepare('insert into session_messages_sent values(?,?,?,?)').run(args.taskId, args.message, 'delivered', at(0));
      calls.push({ tool, ...args });
      result = { content: [{ text: 'ok' }] };
    }
    res.end(JSON.stringify({ jsonrpc: '2.0', id, result }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server;
}
const now = Date.parse('2026-12-29T16:00:00Z');
const at = days => new Date(now - days * 864e5).toISOString();

function fill(dir, db, repo, source, project) {
  const index = new DatabaseSync(path.join(dir, 'kangentic/index.db'));
  index.prepare('update projects set name=?, github_url=null').run(project.name);
  index.close();
  for (const table of ['tasks','swimlanes','workflows','memory_task_summaries','task_attachments',
    'task_moves','sessions','session_activity_intervals','memory_chunks']) db.exec('delete from ' + table);
  ['To Do', ...project.steps, 'Done'].forEach((n, i) =>
    db.prepare('insert into swimlanes values(?,?,?,?,0)').run(n, n, n === 'To Do' ? 'todo' : n === 'Done' ? 'done' : null, i));
  for (const group of new Set(project.cards.map(c => c.group))) {
    const tasks = project.cards.filter(c => c.group === group && c.state === 'planned').map(c => ({ title: c.title }));
    db.prepare('insert into workflows values(?,?,?,?)').run(group, group, tasks.length ? 'draft' : 'running', JSON.stringify({ tasks }));
  }
  for (const c of project.cards.filter(c => c.state !== 'planned')) {
    const lane = c.state === 'done' ? 'Done' : c.state === 'todo' ? 'To Do' : c.step, id = 'c' + c.id;
    db.prepare('insert into tasks values(?,?,?,?,?,?,?,null,null,null,null,?,?)')
      .run(id, +c.id, c.title, '', lane, +c.id, c.group, c.finishedAt ? at(c.finishedAt) : null, at(0));
    const pr = c.links?.find(l => /\/pull\/\d+$/.test(l.url));
    if (pr) db.prepare('update tasks set pr_number=?, pr_url=? where id=?').run(+pr.url.split('/').pop(), pr.url, id);
    if (c.summary) {
      const file = path.join(dir, id + '.md');
      fs.writeFileSync(file, '# What was shipped\n\n' + c.summary + '\n');
      db.prepare('insert into task_attachments values(?,?,?,?)').run(id, 'what-was-shipped.md', file, at(c.finishedAt));
    }
    if (c.state === 'doing') {
      db.prepare('insert into task_moves values(?,?)').run(id, at(c.startedAt));
      db.prepare('insert into sessions values(?,?,?,?)').run(id, c.working ? 'running' : 'exited', at(c.startedAt), '');
      if (c.working) db.prepare('insert into session_activity_intervals values(?,null)').run(id);
    }
    if (c.waiting) db.prepare('insert into memory_chunks values(?,?,?,?,?,1)')
      .run(id, 'conversation', 'assistant', 'Assistant: ' + c.waiting.detail, now - 100000);
    for (const f of c.pictures || []) db.prepare('insert into task_attachments values(?,?,?,?)')
      .run(id, f.title.toLowerCase().replaceAll(' ', '-').replaceAll(',', '') + path.extname(f.file), path.join(source, f.file), at(c.finishedAt));
  }
  fs.cpSync(path.join(source, '.agenttales'), path.join(repo, '.agenttales'), { recursive: true });
}

// The approved tour predates the three additional demo cards and choice buttons.
// Its stand-in extracts the choices from the original question text.
export function approved(name) {
  if (!names.includes(name)) return;
  const project = JSON.parse(fs.readFileSync(path.join(projects, name, 'agenttales.json')));
  const additions = { ridgeline: '15', stockwell: '13', switchover: '13' };
  project.cards = project.cards.filter(c => c.id !== additions[name]);
  if (name === 'ridgeline') delete project.cards.find(c => c.id === '11').waiting.choices;
  return project;
}

export async function photograph(name, run) {
  assert.ok(['all', 'demo', 'answers', 'empty'].includes(name) || names.includes(name), 'Choose ' + names.join(', '));
  const scratch = path.join(root, 'build/scratch');
  fs.mkdirSync(scratch, { recursive: true });
  fs.mkdirSync(path.join(out, 'show'), { recursive: true });
  const dir = fs.mkdtempSync(path.join(scratch, 'show-'));
  process.env.AGENTTALES_HOME = path.join(dir, 'home');
  process.env.KANGENTIC_DATA_DIR = path.join(dir, 'kangentic');
  const servers = [], calls = [];
  process.env.HOME = dir;
  fs.writeFileSync(path.join(dir, 'agenttales'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  process.env.PATH = dir + path.delimiter + process.env.PATH;
  let db, repo;
  try {
    const { Watch } = await import('../../../src/watch.js');
    const { serve } = await import('../../../src/server.js');
    const { saveConfig } = await import('../../../src/config.js');
    const watch = new Watch();
    if (name === 'empty') {
      saveConfig({ folders: [] });
    } else if (name === 'all' || name === 'demo') {
      saveConfig({ folders: setUp(dir, now, name === 'all' ? approved : undefined) });
    } else {
      const answers = name === 'answers';
      const fake = answers && await receiver(calls, () => db);
      if (fake) servers.push(fake);
      ({ db, repo } = kangentic(dir, { url: 'http://127.0.0.1:' + (fake ? fake.address().port : 0) + '/mcp' }));
      const source = path.join(projects, answers ? 'ridgeline' : name);
      const project = answers ? JSON.parse(fs.readFileSync(path.join(source, 'agenttales.json'))) : approved(name);
      fill(dir, db, repo, source, project);
      saveConfig({ projects: { 'kangentic:p1': { about: project.about } } });
    }
    await watch.find();
    for (const s of watch.state.values()) watch.read(s);
    if (name !== 'answers') await watch.ship();
    async function app({ readOnly = false } = {}) {
      const server = await serve(watch, { port: 0, readOnly });
      servers.push(server);
      const route = !db ? '/' : '/p/' + (name === 'answers' ? 'ridgeline' : name);
      return 'http://127.0.0.1:' + server.address().port + route;
    }
    await browser(page => run({ page, app, watch, db, repo, calls, dir }));
  } finally {
    for (const server of servers) { server.close(); server.closeAllConnections(); }
    db?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function take(page, url, dark, width, height, action, scale = 2) {
  return page(width, dark, async ({ call, evaluate, until }) => {
    if (dest !== root) fs.writeFileSync(path.join(dest, "chrome"), (await call("Browser.getVersion")).product);
    await call('Emulation.setLocaleOverride', { locale: 'en-GB' });
    await call('Emulation.setTimezoneOverride', { timezoneId: 'UTC' });
    await call('Page.addScriptToEvaluateOnNewDocument', { source:
      `window.Date = class extends Date { constructor(...a) { super(...(a.length ? a : [${now}])); } static now() { return ${now}; } }` });
    await call('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('at:skip-skill','true')" });
    await call('Page.navigate', { url });
    await until("/Up to date|tasks.title|Some boards/.test(document.querySelector('#live')?.textContent || '')");
    await evaluate("document.querySelectorAll('img').forEach(i => i.loading = 'eager')");
    await evaluate('Promise.all([...document.images].map(i => i.decode()))');
    await until('[...document.querySelectorAll("video")].every(v => !v.seeking && v.readyState >= 2)');
    async function shot(name, area, quality = 80) {
      checkText(await evaluate('document.body.innerText'));
      // Reproduce the approved corners. Clipping added later for stacked
      // marks changes the anti-aliasing even on these plain example labels.
      await evaluate(`document.querySelectorAll('#you .ask, #you .choices > *')
        .forEach(el => el.style.overflow = 'visible')`);
      const clip = typeof area !== 'string' ? area : await evaluate(`(() => {
        const r = document.querySelector('${area}').getBoundingClientRect();
        return { x: Math.floor(r.x + scrollX), y: Math.floor(r.y + scrollY), width: Math.ceil(r.width), height: Math.ceil(r.height) };
      })()`);
      const { data } = await call('Page.captureScreenshot', { format: 'webp', quality, captureBeyondViewport: true, clip: { ...clip, scale: 1 } });
      const file = name === 'screens' ? (dark ? 'screens-night.webp' : 'screens-light.webp') : name + (dark ? '-dark' : '') + '.webp';
      const folder = ['guide', 'ridgeline'].includes(name) ? path.join(dest, 'docs/pictures') : out;
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, file), Buffer.from(data, 'base64'));
      console.log(file, clip.width * scale, clip.height * scale);
    }
    await action({ shot, evaluate, until, call });
  }, height, scale);
}

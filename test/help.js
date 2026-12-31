/** Made-up boards for the tests. Nothing here reads or changes anything of yours. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const PNG = (w, h) => { const b = Buffer.alloc(64); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); b.writeUInt32BE(w * h + w, 40); return b; };
// Windows refuses to remove a room while SQLite still has its board open.
const databases = new Map();
export function room(t) {
  const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'agenttales-test-'))), was = { ...process.env };
  process.env.AGENTTALES_HOME = path.join(d, 'home'); process.env.KANGENTIC_DATA_DIR = path.join(d, 'kangentic');
  t.after(() => {
    process.env.AGENTTALES_HOME = was.AGENTTALES_HOME ?? '';
    process.env.KANGENTIC_DATA_DIR = was.KANGENTIC_DATA_DIR ?? '';
    databases.get(d)?.close();
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 });
  });
  return d;
}
export const cli = (args, opt = {}) => { try { return { code: 0, out: execFileSync(process.execPath, [path.join(import.meta.dirname, '../bin/agenttales.js'), ...args], { encoding: 'utf8', stdio: 'pipe', ...opt }) }; } catch (e) { return { code: e.status, out: e.stdout + e.stderr }; } };

export const ago = n => new Date(Date.now() - n * 1000).toISOString();
export function kangentic(d, { url } = {}) {
  const home = path.join(d, 'kangentic'), repo = path.join(d, 'repo'); fs.mkdirSync(path.join(home, 'projects'), { recursive: true }); fs.mkdirSync(path.join(repo, '.kangentic'), { recursive: true });
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.test', ...a], { encoding: 'utf8', stdio: 'pipe' }).trim();
  git('init', '-q', '-b', 'main'); git('commit', '-q', '--allow-empty', '-m', 'start'); const from = git('rev-parse', 'HEAD');
  fs.mkdirSync(path.join(repo, 'docs')); fs.writeFileSync(path.join(repo, 'docs/new-lamp.png'), PNG(800, 600)); fs.writeFileSync(path.join(repo, 'docs/lamp-before.png'), PNG(801, 600)); fs.writeFileSync(path.join(repo, 'docs/tiny.png'), PNG(20, 20)); git('add', '.'); git('commit', '-q', '-m', 'lamp'); const to = git('rev-parse', 'HEAD');
  const i = new DatabaseSync(path.join(home, 'index.db')); i.exec('create table projects(id text,name text,path text,github_url text,remote_host_id text)'); i.prepare('insert into projects values(?,?,?,?,null)').run('p1', 'Lamp Shop', repo, 'https://github.com/example/lamps'); i.close();
  const b = new DatabaseSync(path.join(home, 'projects/p1.db'));
  databases.set(d, b);
  const close = b.close.bind(b);
  b.close = () => {
    if (b.isOpen) close();
    databases.delete(d);
  };
  b.exec(`create table swimlanes(id text,name text,role text,position int,is_archived int default 0);
    insert into swimlanes values('t','To Do','todo',0,0),('e','Executing',null,1,0),('r','Review',null,2,0),('s','Sign-off',null,3,0),('w','won''t do',null,4,0),('d','Done','done',5,1);
    create table tasks(id text,display_id int,title text,description text,swimlane_id text,position int,workflow_id text,pr_number int,pr_url text,fork_point_sha text,head_sha text,archived_at text,updated_at text);
    create table workflows(id text,title text,state text,draft_json text); create table memory_task_summaries(task_id text,summary text);
    create table task_attachments(task_id text,filename text,file_path text,created_at text); create table backlog_tasks(id text,description text);
    create table task_moves(task_id text,at text); create table sessions(task_id text,status text,started_at text,prompt text); create table session_activity_intervals(task_id text,ended_at text);
    create table memory_chunks(task_id text,corpus text,role text,text text,ts_end int,seq int); create table session_messages_sent(task_id text,message text,status text,created_at text);`);
  const add = (id, n, title, lane, x = {}) => b.prepare('insert into tasks values(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, n, title, '', lane, n, x.flow ?? null, x.pr ?? null, x.pr ? `https://github.com/example/lamps/pull/${x.pr}` : null, x.from ?? null, x.to ?? null, x.done ?? null, ago(60));
  add('a1', 1, 'feat: a brighter lamp', 'd', { done: ago(500), from, to, pr: 4, flow: 'f' }); add('a2', 2, 'Shade colours', 'd', { done: ago(400) }); add('a3', 3, 'Dimmer', 'e'); add('a4', 4, 'Remote control', 'r'); add('a5', 5, 'Prices', 's'); add('a6', 6, 'Wall lamps', 't'); add('a7', 7, 'Dropped idea', 'w');
  b.prepare('insert into workflows values(?,?,?,?),(?,?,?,?)').run('f', 'Better lamps', 'running', null, 'g', 'Next season', 'draft', JSON.stringify({ tasks: [{ title: 'Solar lamps' }, { title: 'Wall lamps', existing_task_id: 'a6' }] }));
  b.exec("insert into memory_task_summaries values('a1','Made the lamp brighter.'),('a2','Added colours.')");
  const say = (id, text, live) => { b.prepare('insert into task_moves values(?,?)').run(id, ago(300)); b.prepare('insert into sessions values(?,?,?,?)').run(id, live ? 'running' : 'exited', ago(290), ''); if (live) b.prepare('insert into session_activity_intervals values(?,null)').run(id); if (text) b.prepare('insert into memory_chunks values(?,?,?,?,?,1)').run(id, 'conversation', 'assistant', 'Assistant: ' + text, Date.now() - 1e5); };
  say('a3', 'Still building. Any thoughts?', true); say('a4', 'I tried both.\n\nNeeds you: Radio or infrared?'); say('a5', 'All checked.');
  const shots = path.join(d, 'shots'); fs.mkdirSync(shots); fs.writeFileSync(path.join(shots, 'x1.png'), PNG(900, 500)); fs.writeFileSync(path.join(shots, 'x2.md'), '# What was shipped\n\nLamps come in **four** colours.\n');
  b.prepare('insert into task_attachments values(?,?,?,?),(?,?,?,?)').run('a2', 'four-shade-colours.png', path.join(shots, 'x1.png'), ago(410), 'a2', 'what-was-shipped.md', path.join(shots, 'x2.md'), ago(410));
  if (url) fs.writeFileSync(path.join(repo, '.kangentic/mcp-config.json'), JSON.stringify({ mcpServers: { kangentic: { url, headers: { Authorization: 'Bearer made-up' } } } }));
  return { db: b, repo, git };
}

/** Backlog.md: one Markdown file for each task, with YAML at the top. */
import { guarded, supervised } from '../git.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import { approvalColumn, choicesIn, signOff } from '../choices.js';
import fs from 'node:fs';
import { readText as bounded } from '../read.js';
import path from 'node:path';

const HOMES = ['backlog', '.backlog'];
function homeOf(folder, forReply = false) {
  let custom;
  try {
    const text = readText(path.join(folder, 'backlog.config.yml'));
    if (text) custom = frontmatter('---\n' + text + '\n---\n').data.backlog_directory;
  } catch (e) {
    if (forReply) throw e;
    // A conventional folder may still identify the project.
  }
  const present = dir => ['tasks', 'config.yml'].some(f => fs.existsSync(path.join(dir, f)));
  let chosen;
  if (typeof custom === 'string' && custom && !path.isAbsolute(custom)) {
    const dir = path.resolve(folder, custom);
    if (!outside(folder, dir) && present(dir) && !outside(fs.realpathSync(folder), fs.realpathSync(dir))) chosen = dir;
  }
  // Conventional folders may be links to a shared backlog.
  const standard = HOMES.map(name => path.resolve(folder, name));
  const selected = chosen || standard.find(present);
  // Backlog.md can prefer a different folder when it writes.
  if (forReply && custom && (typeof custom !== 'string' || path.resolve(folder, custom) !== selected))
    throw Error('Cannot confirm the configured backlog folder. Answer in Backlog.md itself');
  if (forReply && standard.some(dir => dir !== selected && fs.existsSync(dir)))
    throw Error('This project has more than one backlog folder. Answer in Backlog.md itself');
  return selected;
}
function home(p) {
  const dir = homeOf(p.path);
  if (!dir || (p.hadTasks && !fs.existsSync(path.join(dir, 'tasks')))) throw new Error('Its backlog or tasks folder can’t be found');
  return dir;
}

// Tasks can be renamed between the directory listing and the read.
function access(file, read) {
  try { return read(file); }
  catch (cause) {
    if (cause.code === 'ENOENT') return null;
    throw new Error('Check that you can open the Backlog.md folders and task files', { cause });
  }
}
const list = dir => (access(dir, fs.readdirSync) || []).filter(f => f.endsWith('.md') && !/^readme/i.test(f)).map(f => path.join(dir, f));
const readText = file => access(file, f => bounded(f, f.endsWith('.md') ? 5e6 : 1e6));

/** Just the YAML these files use: plain values, quoted values and lists. Anything deeper is skipped, not guessed at. */
export function frontmatter(text) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text); if (!m) return { data: {}, body: text };
  const data = {}; let key = null, folded = false;
  const plain = v => { v = v.trim(); if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'"); if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } } return v; };
  for (const l of m[1].split(/\r?\n/)) {
    const top = /^([\w-]+):\s*(.*)$/.exec(l), item = /^\s+-\s+(.*)$/.exec(l);
    if (top) { key = top[1]; folded = /^[>|][+-]?$/.test(top[2]); data[key] = folded ? '' : top[2] === '' ? [] : /^\[.*\]$/.test(top[2]) ? top[2].slice(1, -1).split(',').map(plain).filter(Boolean) : plain(top[2]); }
    else if (key === 'workflow_history' && Array.isArray(data[key])) {
      // Only the transition date and destination matter. Comments also change updated_date.
      const at = /^\s+- at:\s*(.+)$/.exec(l), status = /^\s+status:\s*(.+)$/.exec(l);
      if (at) data[key].push({ at: plain(at[1]) });
      if (status && data[key].length) data[key].at(-1).status = plain(status[1]);
    }
    else if (item && Array.isArray(data[key])) data[key].push(plain(item[1]));
    else if (folded && /^\s/.test(l)) data[key] = (data[key] + ' ' + l.trim()).trim();
  }
  return { data, body: text.slice(m[0].length) };
}

const section = (body, name) => {
  const m = new RegExp(`^## ${name}[^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'mi').exec(body);
  return m ? m[1].replace(/<!--[\s\S]*?-->/g, '').trim() : '';
};
const first = s => s.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
const when = v => { if (!v) return undefined; const d = new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v) ? v.replace(' ', 'T') + 'Z' : v); return isNaN(d) ? undefined : d.toISOString(); };

function settings(p) {
  for (const file of [path.join(home(p), 'config.yml'), path.join(p.path, 'backlog.config.yml')]) {
    const text = readText(file);
    if (text !== null) return frontmatter('---\n' + text + '\n---\n').data;
  }
  return {};
}

// Other sections (notably descriptions) can contain examples of a whole Q&A.
// Within Q&A every line of user text is quoted, including headings and markers.
function question(body, status, columns) {
  const rest = body.replace(/^<!-- (COMMENTS|SECTION:(?!QUESTIONS:)[\w-]+):BEGIN -->\s*$[\s\S]*?^<!-- \1:END -->\s*$/gm, '');
  const block = [...rest.matchAll(/^<!-- SECTION:QUESTIONS:BEGIN -->\s*$([\s\S]*?)^<!-- SECTION:QUESTIONS:END -->\s*$/gm)].at(-1)?.[1];
  if (!block) return;
  for (const entry of block.split(/(?=^### Q\d+\s*$)/m)) {
    const header = /^### Q(\d+)\s+Asked (\S+)/.exec(entry);
    if (!header || /^Answered /m.test(entry)) continue;
    const detail = [...entry.matchAll(/^> ?(.*)$/gm)].map(m => m[1]).join('\n').trim();
    if (!detail) continue;
    const before = detail.split(/^(?:Choices:|\*\*Choices:\*\*|## Choices:?)\s*$/im)[0].trim();
    const text = before.split(/\n\s*\n/).at(-1) || detail;
    const choices = choicesIn(detail);
    const act = approvalColumn(status) || signOff(text, choices, columns) ? 'For a sign-off or a move, open the task in Backlog.md.' : '';
    return { question: Number(header[1]), waiting: { text, detail, since: when(header[2]), links: [], act, choices: act ? [] : choices } };
  }
}

const nodeDir = path.dirname(process.execPath);
const folders = () => (process.env.PATH || '').split(path.delimiter).filter(d => path.isAbsolute(d));
function outside(root, file) {
  const rel = path.relative(root, file);
  return rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel);
}

export function usualFolders(platform) {
  return [...(platform === 'win32' ? [] : ['/opt/homebrew/bin', '/usr/local/bin']),
    path.join(os.homedir(), '.local/bin'), path.join(os.homedir(), '.bun/bin')];
}

export function command(project, dirs = [...folders(), nodeDir, ...usualFolders(process.platform)]) {
  const root = fs.realpathSync(project);
  const names = process.platform === 'win32' ? ['backlog.exe', 'node_modules/backlog.md/cli.js'] : ['backlog'];
  for (const dir of dirs) for (const name of names) {
    if (!path.isAbsolute(dir) || !outside(root, dir)) continue;
    const file = path.join(dir, name);
    try {
      if (!outside(root, fs.realpathSync(dir)) || !outside(root, fs.realpathSync(file)) || !fs.statSync(file).isFile()) continue;
      fs.accessSync(file, name.endsWith('.js') ? fs.constants.R_OK : fs.constants.X_OK);
      return name.endsWith('.js') ? [process.execPath, file] : [file];
    } catch { /* Try the next installation. */ }
  }
  throw Error('Install Backlog.md 2 or later to send an answer');
}

function stopped(why) {
  const message = why === 'settings' ? 'This project’s Git settings run a program' :
    'Backlog.md used Git in a way AgentTales hasn’t checked';
  return Object.assign(Error(message + '. Answer in Backlog.md itself'), { stopped: true, reason: message });
}

export const timeout = 30000;
async function run([file, ...prefix], args, cwd, limit) {
  const base = guarded();
  for (const k of Object.keys(base)) if (/^(PATH|BACKLOG_CWD|GIT_DIR|GIT_WORK_TREE|GIT_INDEX_FILE)$/i.test(k)) delete base[k];
  const dirs = [nodeDir, ...folders().filter(dir => outside(cwd, dir))];
  const { env, stopped: reason } = supervised(base, dirs);
  const folder = homeOf(cwd, true);
  if (!folder) throw Error('Its backlog or tasks folder can’t be found');
  // Refuse early where we can. The wrapper also checks every later invocation in its actual directory.
  if (args[0] === '--version' && process.platform !== 'win32') {
    for (const place of [cwd, fs.realpathSync.native(folder)]) {
      try { await promisify(execFile)('git', ['ls-files', '-s', '--', '.git'], { cwd: place, env, timeout: 5000 }); }
      catch { /* A backlog need not be in a Git repository. */ }
      const why = reason();
      if (why) throw stopped(why);
    }
  }
  return new Promise((resolve, reject) => {
    const child = execFile(file, [...prefix, ...args], { cwd, env, timeout: limit, windowsHide: true }, (error, stdout, stderr) => {
      const why = reason();
      if (!error) return resolve(stdout.trim());
      if (why) return reject(stopped(why));
      if (process.platform === 'win32' && /Cannot locate the shared Git lock/.test(stderr + stdout))
        return reject(Error('On Windows, answer in Backlog.md itself when the project uses Git'));
      if (error.killed || error.signal) {
        if (args[0] === '--version') return reject(Error('Backlog.md took too long to report its version'));
        return reject(Object.assign(Error('Backlog.md took too long to answer'), { uncertain: true }));
      }
      const line = (stderr.trim() || stdout.trim()).split(/[\r\n]/)[0].slice(0, 200).trimEnd().replace(/\.$/, '');
      reject(Error(line && !/[\\/]/.test(line) ? line : 'Backlog.md couldn’t run. Check its installation'));
    });
    child.stdin?.end();
  });
}

async function answer(p, card, text, ref, limit = timeout) {
  const cmd = command(p.path);
  const version = await run(cmd, ['--version'], p.path, limit);
  if (!(Number(/^v?(\d+)\./.exec(version)?.[1]) >= 2)) throw Error('Use Backlog.md 2 or later to answer here');
  // Backlog.md 2.1.1 migrates projects older than data format 2.0.2 on first use.
  const marker = settings(p).backlog_data_version;
  const data = typeof marker === 'string' && /^v?(\d+)\.(\d+)\.(\d+)$/.exec(marker);
  if (!data || Number(data[1]) < 2 || (Number(data[1]) === 2 && Number(data[2]) === 0 && Number(data[3]) < 2))
    throw Error('Run backlog task list in the project first. It will update the project’s files');
  const message = `${text}\n\n(Sent by the project's owner from AgentTales. Reference ${ref})`;
  const args = !card ? ['draft', 'create', '--description=' + message, '--', ('Feedback: ' + text.replace(/\s+/g, ' ')).slice(0, 120)]
    : card.question ? ['task', 'answer', '--author', 'AgentTales', '--', card.id, String(card.question), message]
    : ['task', 'edit', '--author', 'AgentTales', '--comment=' + message, '--', card.id];
  try { await run(cmd, args, p.path, limit); }
  catch (error) {
    if (!error.stopped || !arrived(p, card, ref)) throw error;
    const saved = card ? 'It’s on the task in Backlog.md' : 'It’s a draft';
    return { state: 'sent', say: saved + ', but not committed. ' + error.reason + '.' };
  }
  return arrived(p, card, ref) || { state: 'unsure', say: 'Backlog.md took it, but it can’t be seen yet. Check there before sending again.' };
}

function arrived(p, card, ref) {
  const h = home(p);
  for (const dir of ['tasks', 'completed', 'drafts']) {
    for (const file of list(path.join(h, dir))) if (readText(file)?.includes(`Reference ${ref})`)) {
      return { state: 'sent', say: card ? 'It’s on the task in Backlog.md. No agent was started. Its agent sees it when it next reads the task.'
        : 'It’s a draft in Backlog.md. No agent was started.' };
    }
  }
  return null;
}

export default {
  canAnswer: true, answer, arrived,
  goes: { card: 'Goes on the task in Backlog.md. No agent starts.', feedback: 'Becomes a draft in Backlog.md. No agent starts.' },
  order: 20, id: 'backlog', name: 'Backlog.md',
  start: 'In the project folder with backlog, .backlog or backlog.config.yml, run {add}.',
  detects: folder => !!homeOf(folder),
  find(config, previous = []) {
    // Empty checkouts may lack tasks. Losing it after a successful read is different.
    const known = new Set(previous.filter(p => p.hadTasks).map(p => p.path));
    return config.folders.flatMap(f => {
      const dir = homeOf(f);
      if (!dir) return [];
      let name;
      try { name = settings({ path: f }).project_name; } catch { /* read() explains an unreadable config */ }
      const hadTasks = known.has(f) || fs.existsSync(path.join(dir, 'tasks'));
      return { key: `backlog:${f}`, hadTasks, name: typeof name === 'string' && name.trim() || path.basename(f), path: f };
    });
  },
  stamp(p) {
    const h = home(p), stamps = [JSON.stringify(settings(p).statuses)];
    for (const d of ['tasks', 'completed', 'drafts']) for (const f of list(path.join(h, d))) {
      const stat = access(f, fs.statSync);
      if (stat) stamps.push(d, path.basename(f), stat.mtimeMs, stat.size);
    }
    return stamps.join('|');
  },
  read(p) {
    const h = home(p), cards = [], steps = new Set(), columns = settings(p).statuses;
    for (const d of ['tasks', 'completed']) for (const f of list(path.join(h, d))) {
      const text = readText(f);
      if (text === null) continue;
      const { data, body } = frontmatter(text);
      if (!data.id && !data.title) continue;
      const status = String(data.status || ''), done = d === 'completed' || /^(done|completed?|closed|shipped)$/i.test(status), todo = /^(to ?do|backlog|open|new|draft)?$/i.test(status);
      if (!done && !todo) steps.add(status);
      const notes = section(body, 'Final Summary') || section(body, 'Implementation Notes');
      const last = Array.isArray(data.workflow_history) && data.workflow_history.at(-1);
      const since = last && last.status === status ? when(last.at) : undefined;
      cards.push({
        id: String(data.id || path.basename(f, '.md')), title: String(data.title || data.id), state: done ? 'done' : todo ? 'todo' : 'doing', step: done || todo ? '' : status,
        group: Array.isArray(data.milestone) ? '' : data.milestone || '', working: false, finishedAt: done ? since || when(data.updated_date) || access(f, fs.statSync)?.mtime.toISOString() : undefined, startedAt: when(data.created_date),
        summary: first(notes) || first(section(body, 'Description')), links: [].concat(data.references || []).filter(u => /^https?:/.test(u)).map(u => ({ label: u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60), url: u })),
        evidence: { files: [] },
        ...(!done && question(body, status, columns) || {
          waiting: !done && (/block|wait|needs|review by owner/i.test(status) || approvalColumn(status)) ? {
            text: `This is marked “${status}”.`, detail: notes, since, links: [],
            act: 'When it’s settled, change its status in Backlog.md.',
          } : null,
        }),
      });
    }
    return { steps: [...steps], cards, ideas: list(path.join(h, 'drafts')).length };
  },
};

/**
 * Kangentic: a desktop board that runs coding agents. https://github.com/Kangentic/kangentic
 * Reads its local databases without changing them. Those tables are Kangentic's own and may change, so every query that isn't
 * essential is allowed to fail: a page with less on it is better than no page. Answers go through Kangentic's local MCP server only.
 */
import { setTimeout as wait } from 'node:timers/promises';
import { readText } from '../read.js';
import { delivery } from '../answers.js';
import { approvalColumn, choicesIn, signOff } from '../choices.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const NEEDED = { tasks: ['id', 'title', 'swimlane_id'], swimlanes: ['id', 'name', 'position'] };
/** Columns where a card sits because a person must do something, whatever its agent last said. */
const yourColumn = name => approvalColumn(name) || /^(waiting.*|blocked|needs .*|owner.*)$/i.test(name);
const DROPPED = /^(won.?t do|cancell?ed|dropped)$/i;
/** How an agent says it has stopped for a person. docs/agents.md asks agents to use the first one. */
const ASKED = /^(?:Needs you|Needs owner|Needs input|Verdict: (?:Needs|Stopped)[^.:\n]*)[.:]\s*(.*)$/gim;

function look() {
  if (process.env.KANGENTIC_DATA_DIR) return [path.resolve(process.env.KANGENTIC_DATA_DIR)];
  const h = os.homedir(), places = process.platform === 'darwin' ? [path.join(h, 'Library/Application Support/Kangentic'), path.join(h, 'Library/Application Support/kangentic')]
    : process.platform === 'win32' ? [path.join(process.env.APPDATA || path.join(h, 'AppData/Roaming'), 'kangentic')] : [path.join(process.env.XDG_CONFIG_HOME || path.join(h, '.config'), 'kangentic')];
  return places;
}
export function dataDir() {
  const places = look();
  return places.find(p => fs.existsSync(p)) || places[0];
}
const dbFile = p => path.join(dataDir(), 'projects', p.id + '.db');

function open(file) {
  if (!fs.existsSync(file)) throw new Error('Its board file can’t be found');
  let d;
  try { d = new DatabaseSync(file, { readOnly: true, timeout: 4000 }); d.prepare('select 1 from sqlite_master limit 1').get(); return d; } catch (e) {
    d?.close();
    // Kangentic is closed and left no working files. With nothing unsaved beside it, the file alone is complete.
    if (/busy|locked/i.test(e.message)) throw e;
    const wal = file + '-wal';
    if (fs.existsSync(wal) && fs.statSync(wal).size) throw e;
    const u = pathToFileURL(file); u.search = '?immutable=1';
    return new DatabaseSync(u, { readOnly: true });
  }
}
function explain(cause) {
  if (cause.code !== 'ERR_SQLITE_ERROR') throw cause;
  const message = /busy|locked/i.test(cause.message) ? 'Kangentic is busy. Try again in a moment'
    : /not a database|malformed|corrupt/i.test(cause.message) ? 'The board looks damaged. Check it in Kangentic'
    : 'The board can’t be read. Check it in Kangentic and update AgentTales';
  throw new Error(message, { cause });
}

const all = (d, sql, ...a) => d.prepare(sql).all(...a);
const maybe = (d, sql, ...a) => { try { return all(d, sql, ...a); } catch { return []; } };
const list = s => { try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const plain = t => t.replace(/^(feat|fix|chore|docs|refactor|test|perf)(\([^)]*\))?!?:\s*/i, '').replace(/^./, c => c.toUpperCase());
const web = u => (/^https:\/\//.test(u || '') ? u : null);

/** What the card's agent said last, if it said it after the card last moved. */
function lastWord(d, task, moved) {
  const [r] = maybe(d, `select * from memory_chunks where task_id=? and corpus='conversation' and role in ('assistant','mixed') order by ts_end desc, seq desc limit 1`, task);
  if (!r?.ts_end || (moved && r.ts_end < Date.parse(moved) - 5000)) return null;
  // A report can span rows and quote “User:” or “Tool:” as labels. Tool results
  // and thinking are boundaries even in rows marked as assistant-only.
  function lastMark(row) {
    const mark = row.role === 'assistant'
      ? /^(Assistant(?: \(thinking\))?|Tool result):(?:[ \t]|$)/gm
      : /^(Assistant(?: \(thinking\))?|User|Tool(?: result)?):(?:[ \t]|$)/gm;
    return [...row.text.matchAll(mark)].at(-1);
  }
  let text = r.text, last = lastMark(r);
  if (r.doc_id && !last) {
    for (const row of maybe(d, 'select text, role from memory_chunks where task_id=? and doc_id=? and seq<? order by seq desc limit 6', task, r.doc_id, r.seq)) {
      text = row.text + '\n\n' + text;
      last = lastMark(row);
      if (last) break;
    }
  }
  if (last ? last[1] !== 'Assistant' : /^(User|Tool):/.test(text)) return null;
  const said = text.slice(last ? last.index + last[0].length : 0).trim();
  return { said, at: new Date(r.ts_end).toISOString() };
}

function waitingLabel(task) {
  return list(task.labels).find(label => typeof label === 'string' &&
    /^waiting\b/i.test(label.trim()) && !/(?:#|\bcard\s+)\d+/i.test(label));
}

function labelledQuestion(task, label) {
  const section = task.description?.match(/^(?:##\s+|\*\*)Waiting\b/im);
  if (!section) return `Its label says “${label}”.`;
  const paragraph = task.description.slice(section.index).replace(/^## +Waiting *\r?\n/i, '').trim()
    .split(/\n\s*\n/, 1)[0];
  return paragraph.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[#*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300)
    || `Its label says “${label}”.`;
}

function agentLinks(said, card) {
  const links = [], seen = new Set(card.links.map(link => link.url));
  for (const [match] of said.slice(-1500).matchAll(/\bhttps?:\/\/[^\s<>"`]+/gi)) {
    const url = URL.parse(match.replace(/[.,;:!?')\]}*_]+$/, ''));
    if (!url || url.username || url.password || seen.has(url.href)) continue;
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) continue;
    links.push({ label: `Open the agent’s link (${url.host})`, url: url.href });
    seen.add(url.href);
    if (links.length === 2) break;
  }
  return links;
}

function waitingFor(lane, word, card, task, columns, label) {
  const said = word?.said || '';
  // Ignore examples early in long reports, keeping the original offset for the list.
  const asked = [...said.matchAll(ASKED)].findLast(m => m.index >= said.length - 2000);
  const question = !asked && /\?\s*$/.test(said) ? said.split(/\n\s*\n/).at(-1).trim() : '';
  const plan = /\b[A-Z][A-Z0-9_]*PLAN_PENDING$/.test(said);
  if (!asked && !question && !plan && !label && !yourColumn(lane)) return null;
  const text = plan ? 'Its plan is ready and waits for your approval.' :
    asked?.[1]?.trim() || question || (label ? labelledQuestion(task, label) : `It’s in “${lane}”.`);
  const choices = choicesIn(said.slice(0, asked?.index ?? said.length - question.length));
  let act = '';
  if (plan) act = `Review the plan for card ${card.id} in Kangentic.`;
  else if (label) act = `Check card ${card.id} in Kangentic and remove its waiting label when settled.`;
  else if (approvalColumn(lane) || signOff(asked?.[0] || text, choices, columns)) {
    const pr = card.links[0]?.label;
    if (!pr) act = `If this is a sign-off or a move, do it in Kangentic, on card ${card.id}.`;
    else {
      const next = /^merged$/i.test(task.pr_state) ? `${pr} is merged.`
        : /^closed$/i.test(task.pr_state) ? `${pr} is closed.` : `Look at ${pr.toLowerCase()} and approve it there if you’re happy.`;
      act = `${next} If the card still needs moving, do that in Kangentic, on card ${card.id}.`;
    }
  } else if (!asked && !question) act = `When it’s settled, move card ${card.id} on in Kangentic.`;
  return { text, detail: said, since: word?.at, links: agentLinks(said, card), act, choices: act ? [] : choices };
}

export default {
  order: 10, id: 'kangentic', name: 'Kangentic',
  look, start: 'Open Kangentic and add a project there. It appears here by itself.',
  canAnswer: true,
  goes: { card: 'Goes to the card’s agent, and starts it if it’s paused.', feedback: 'Goes to the board’s backlog. No agent starts.' },
  find() {
    const index = path.join(dataDir(), 'index.db'); if (!fs.existsSync(index)) return [];
    let d;
    try {
      d = open(index);
      return all(d, 'select * from projects order by name')
        .map(p => ({ key: `kangentic:${p.id}`, id: p.id, name: p.name,
          away: fs.existsSync(dbFile(p)) ? undefined : 'Its board file can’t be found.',
          path: p.remote_host_id ? null : p.path, links: web(p.github_url) ? [{ label: 'GitHub', url: p.github_url }] : [] }));
    } catch (e) { explain(e); } finally { d?.close(); }
  },
  stamp: p => [dbFile(p), dbFile(p) + '-wal'].map(f => { try { const s = fs.statSync(f); return `${s.mtimeMs}-${s.size}`; } catch { return ''; } }).join('|'),
  read(p) {
    let d;
    try {
      d = open(dbFile(p));
      for (const [t, cols] of Object.entries(NEEDED)) {
        const have = all(d, `pragma table_info(${t})`).map(c => c.name), gone = cols.filter(c => !have.includes(c));
        if (gone.length) throw new Error(`This version of Kangentic keeps its board differently (no ${t}.${gone[0]}). Please update AgentTales`);
      }
      const lanes = all(d, 'select * from swimlanes order by position'), lane = Object.fromEntries(lanes.map(l => [l.id, l]));
      const columns = lanes.map(l => l.name);
      const steps = lanes.filter(l => !l.is_archived && !['todo', 'done'].includes(l.role) && !yourColumn(l.name) && !DROPPED.test(l.name)).map(l => l.name);
      const flows = Object.fromEntries(maybe(d, 'select id, title, state, draft_json from workflows').map(f => [f.id, f]));
      const sums = Object.fromEntries(maybe(d, 'select task_id, summary from memory_task_summaries').map(s => [s.task_id, s.summary]));
      const files = {}; for (const a of maybe(d, 'select task_id, filename, file_path from task_attachments order by created_at desc')) (files[a.task_id] ||= []).push({ file: a.file_path, name: a.filename });
      const cards = [];
      for (const t of all(d, 'select * from tasks order by position')) {
        const l = lane[t.swimlane_id] || { name: '?' }; if (DROPPED.test(l.name)) continue;
        const c = { id: String(t.display_id ?? t.id), key: t.id, title: plain(t.title), group: flows[t.workflow_id]?.title || '', step: '', working: false, waiting: null, summary: sums[t.id] || '', links: [] };
        if (web(t.pr_url)) c.links.push({ label: t.pr_number ? `Pull request ${t.pr_number}` : 'Pull request', url: t.pr_url });
        c.evidence = { files: files[t.id] || [], commits: t.fork_point_sha && t.head_sha ? { from: t.fork_point_sha, to: t.head_sha } : null };
        if (t.archived_at || l.role === 'done') Object.assign(c, { state: 'done', finishedAt: t.archived_at || t.updated_at });
        else {
          const todo = l.role === 'todo', label = waitingLabel(t);
          if (todo) c.state = 'todo';
          if (!todo || label) {
            const moved = maybe(d, 'select at from task_moves where task_id=? order by at desc limit 1', t.id)[0]?.at, [s] = maybe(d, 'select status from sessions where task_id=? order by started_at desc limit 1', t.id);
            const working = s?.status === 'running' && maybe(d, 'select 1 from session_activity_intervals where task_id=? and ended_at is null limit 1', t.id).length > 0;
            // A session can outlive a move to To Do. Only in-progress cards count as working.
            if (!todo) Object.assign(c, { state: 'doing', step: l.name, startedAt: moved, working });
            if (!working) c.waiting = waitingFor(l.name, lastWord(d, t.id, moved), c, t, columns, label);
          }
        }
        cards.push(c);
      }
      for (const f of Object.values(flows)) if (f.state === 'draft') try { for (const t of JSON.parse(f.draft_json || '{}').tasks || []) { const real = t.existing_task_id && cards.find(c => c.key === t.existing_task_id); if (real) real.group ||= f.title; else cards.push({ id: '', title: t.title || '', state: 'planned', group: f.title, step: '', working: false, waiting: null, summary: '', links: [], evidence: { files: [] } }); } } catch { /* a half-written plan */ }
      return { steps, cards, ideas: maybe(d, 'select count(*) n from backlog_tasks')[0]?.n || 0 };
    } catch (e) { explain(e); } finally { d?.close(); }
  },

  /** Gives the person's words to the card's agent. Without a card it becomes a backlog item, which starts nothing. */
  async answer(p, card, text, ref) {
    const k = await Tools.connect(), message = `${text}\n\n(Sent by the project's owner from AgentTales. Reference ${ref})`;
    if (!card) {
      await k.call('create_task', { project: p.id, column: 'Backlog', title: ('Feedback: ' + text.replace(/\s+/g, ' ')).slice(0, 120), description: message });
      return this.arrived(p, null, ref) ? { state: 'sent', say: 'It’s in the board’s backlog. No agent starts until you move it onto the board.' } : { state: 'unsure', say: 'Kangentic took it, but it can’t be seen in the backlog yet.' };
    }
    const args = { project: p.id, taskId: card.key, message };
    let reply, refused = false;
    try { reply = await k.call('resume_task', args); }
    catch (e) {
      if (!e.refused) throw e;
      refused = true;
      reply = e.message;
    }

    // A failed start can still leave a message for the next agent. Never leave two.
    let status = this.arrived(p, card, ref);
    const held = { state: 'held', say: 'Kangentic is keeping your answer for the card’s next agent. Open the card there to start one.' };
    const cancelled = /cancelled|still held/i.test(reply);
    if (refused && !status && !cancelled) {
      reply = await k.call('send_session_message', args);
      status = this.arrived(p, card, ref);
      if (status) return status === 'held' ? held : delivery(status);
      return /queued/i.test(reply) ? delivery('queued') : held;
    }
    if (status === 'held' && !refused && !cancelled) {
      const until = Date.now() + 3000;
      while (status === 'held' && Date.now() < until) {
        await wait(200);
        status = this.arrived(p, card, ref);
      }
      if (!status || status === 'held') return { state: 'held', say: 'Kangentic is starting the agent with your answer.' };
    }
    if (status && status !== 'held') return delivery(status);
    if (cancelled || status === 'held') return held;
    if (/limit|queue/i.test(reply)) return { state: 'sent', queued: true, say: 'Your answer is with the agent, which is waiting for a free place to start.' };
    return { state: 'sent', say: 'The agent was started with your answer.' };
  },
  /** A failed lookup is different from an absent message. Only absence allows a fallback send. */
  arrived(p, card, ref) {
    const d = open(dbFile(p));
    try {
      if (!card) return all(d, 'select 1 from backlog_tasks where description like ?', `%${ref}%`).length ? 'delivered' : null;
      const [row] = all(d, 'select status from session_messages_sent where task_id=? and message like ? order by created_at desc limit 1', card.key, `%${ref}%`);
      switch (row?.status) {
        case 'delivered': case 'delivered_from_hold': return 'delivered';
        case 'queued': case 'held': return row.status;
        case 'refused': case 'failed': case 'cleared': return 'lost';
        case undefined: return all(d, 'select 1 from sessions where task_id=? and prompt like ?', card.key, `%${ref}%`).length ? 'delivered' : null;
        default: throw new Error('Unknown message status');
      }
    } finally { d.close(); }
  },
};

/** Kangentic's own local MCP server. Its address and key change when it restarts, so they are read afresh each time. */
class Tools {
  static config() {
    const d = open(path.join(dataDir(), 'index.db')); let ps; try { ps = all(d, 'select path from projects'); } finally { d.close(); }
    const candidates = [];
    for (const p of ps) try {
      const file = path.join(p.path, '.kangentic/mcp-config.json'), stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.size > 65536) continue;
      const { url, headers = {} } = JSON.parse(readText(file, 65536)).mcpServers.kangentic;
      const u = new URL(url);
      if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) ||
          u.username || u.password || !u.pathname.startsWith('/mcp')) continue;
      if (!headers || typeof headers !== 'object' || Array.isArray(headers) ||
          Object.values(headers).some(v => typeof v !== 'string')) continue;
      candidates.push({ url: u.href, headers, time: stat.mtimeMs });
    } catch { /* Missing or unreadable connection file. */ }
    if (!candidates.length) throw new Error('Kangentic’s connection details can’t be found. Open Kangentic and start any agent once');
    return candidates.sort((a, b) => b.time - a.time);
  }
  static async connect() {
    const end = Date.now() + 8000, tried = new Set();
    for (const c of Tools.config()) {
      if (Date.now() >= end) break;
      if (tried.has(c.url)) continue;
      tried.add(c.url);
      const t = new Tools();
      t.c = c;
      try {
        const info = await t.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {},
          clientInfo: { name: 'agenttales', version: '1' } }, Math.max(1, end - Date.now()));
        if (info?.serverInfo?.name !== 'kangentic') continue;
        await t.rpc('notifications/initialized', null, Math.max(1, end - Date.now()), true);
        return t;
      } catch { /* Another project may still have a working address. */ }
    }
    throw new Error('Kangentic isn’t running, or isn’t answering');
  }
  async rpc(method, params, wait, note) {
    const headers = { ...this.c.headers, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18', ...(this.sid ? { 'Mcp-Session-Id': this.sid } : {}) };
    const r = await fetch(this.c.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params: params || {}, ...(note ? {} : { id: 1 }) }), signal: AbortSignal.timeout(wait), redirect: 'error' });
    if (!r.ok) throw new Error(`Kangentic answered ${r.status}`);
    this.sid = r.headers.get('mcp-session-id') || this.sid;
    const text = await r.text();
    for (const l of text.trimStart().startsWith('{') ? [text] : text.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5))) {
      const j = JSON.parse(l);
      if (j.error) throw Object.assign(new Error(j.error.message || 'refused'), { refused: true });
      if (j.result) return j.result;
    }
  }
  async call(tool, args) {
    let r;
    try {
      r = await this.rpc('tools/call', { name: 'kangentic_' + tool, arguments: args }, 60000);
      if (!r) throw new Error('No reply');
    } catch (e) {
      if (!e.refused) e.uncertain = true;
      throw e;
    }
    const text = (r.content || []).map(c => c.text || '').join('\n').replace(/^\[Project:[^\]]*\]\s*/, '');
    if (r?.isError) throw Object.assign(new Error(text), { refused: true });
    return text;
  }
}

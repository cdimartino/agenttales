/** Beads promises the JSON from bd, not a particular Dolt layout or a current export. */
import { guarded, supervised } from '../git.js';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { readText as bounded } from '../read.js';
import os from 'node:os';
import path from 'node:path';
import { choicesIn, signOff } from '../choices.js';

const steps = new Map([['in_progress', 'In progress'], ['hooked', 'Hooked'], ['blocked', 'Blocked']]);
const standard = new Set([...steps.keys(), 'open', 'deferred', 'closed', 'pinned']);
const gates = new Map([['human', 'your sign-off'], ['timer', 'a set time'], ['gh:pr', 'a pull request'], ['gh:run', 'a check on GitHub']]);
const title = i => i.title?.trim() || i.id;
const epic = i => ['epic', 'molecule'].includes(i.issue_type);
const parent = i => i.parent || i.dependencies?.find(d => d.type === 'parent-child')?.depends_on_id;
// A custom "done" category changes the column, but bd ready still counts it as a blocker.
const cleared = i => i.status === 'closed' || i.status === 'pinned';
const humanGate = i => i?.issue_type === 'gate' && i.await_type === 'human';
const date = s => Number.isFinite(Date.parse(s)) ? new Date(s).toISOString() : undefined;
const live = (i, now) => i.status === 'in_progress' && Date.parse(i.heartbeat_at) > Date.parse(i.started_at) && Date.parse(i.lease_expires_at) > now;

function question(i) {
  if (humanGate(i)) return {
    text: /^Reason: (.+)/m.exec(i.description)?.[1].trim() || 'This needs your sign-off.',
    since: date(i.created_at),
    act: /^[a-z0-9][\w.-]*$/i.test(i.id) ? `When you've decided, run bd gate resolve ${i.id} in the project.`
      : 'Open the gate in Beads to settle it.',
  };
  if (!i.labels?.includes('human')) return null;
  const detail = i.description?.trim() || '';
  const before = detail.split(/^(?:Choices:|\*\*Choices:\*\*|## Choices:?)\s*$/im)[0].trim();
  const text = before.split(/\n\s*\n/).at(-1) || 'This is marked for a person.';
  const choices = choicesIn(detail);
  if (epic(i) || signOff(detail, choices) || signOff(title(i), []))
    return { text, detail, act: 'Open the issue in Beads to settle it.' };
  return { text, detail, choices };
}

// Visit parents first. Number each subtree as one range so we can tell in
// constant time whether a parent is waiting for work inside its own family.
function hierarchy(issues, byId) {
  const children = new Map(), roots = [], nodes = new Map();
  for (const i of issues) {
    const id = parent(i);
    if (!byId.has(id)) roots.push(i);
    else {
      if (!children.has(id)) children.set(id, []);
      children.get(id).push(i);
    }
  }
  // A parent loop has no root. Visit any leftovers once, cutting the loop.
  for (const root of roots.concat(issues)) {
    if (nodes.has(root.id)) continue;
    const stack = [root];
    while (stack.length) {
      const i = stack.at(-1);
      if (!nodes.has(i.id)) {
        const above = nodes.get(parent(i));
        nodes.set(i.id, { issue: i, above, start: nodes.size, group: epic(i) ? title(i) : above?.group || '' });
      }
      const child = children.get(i.id)?.pop();
      if (!child) {
        nodes.get(i.id).end = nodes.size;
        stack.pop();
      } else if (!nodes.has(child.id)) stack.push(child);
    }
  }
  return nodes;
}

// A gate can be the last step. Give it its own card even if nothing follows it.
function gateTitle(node) {
  const name = title(node.issue);
  if (!name.startsWith('Gate: ')) return name;
  const targets = node.targets || [];
  // bd may reorder the list as issues close.
  const first = targets.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '') ||
    a.id.localeCompare(b.id))[0] || node.above?.issue;
  if (!first) return 'Sign-off';
  return 'Sign-off for ' + title(first) + (targets.length > 1 ? ' and ' + (targets.length - 1) + ' more' : '');
}

// Find preparation that can actually finish without this sign-off. A gate
// can be resolved regardless of its parent's state, so index its own edges.
function gateSearch(nodes, done, frozen, budget) {
  for (const node of nodes.values()) {
    if (cleared(node.issue)) continue;
    if (node.above) (node.above.children ||= []).push(node.issue.id);
    for (const id of humanGate(node.issue) ? node.own : node.blockers) {
      const target = nodes.get(id);
      if (target) (target.dependents ||= []).push(node);
    }
  }

  return function preparation(gate) {
    // A parent cannot close until all its open children have finished.
    // Share the search limit across all gates. If exhausted, show the question.
    const behind = new Set([gate.issue.id]);
    for (const id of behind) {
      const { dependents = [], above } = nodes.get(id);
      if ((budget -= 1 + dependents.length) < 0) return [];
      for (const child of dependents) behind.add(child.issue.id);
      if (above) behind.add(above.issue.id);
    }
    const own = gate.own.filter(id => !behind.has(id));
    if (own.length) return own;
    if (gate.above?.needsSignOff) return [];

    let first;
    for (const waiter of gate.dependents || []) {
      if (done(waiter.issue)) continue;
      if (frozen(waiter.issue)) {
        first ||= [waiter.issue.id];
        continue;
      }
      const reasons = new Set(), seen = new Set([gate.issue.id]);
      const todo = humanGate(waiter.issue) ? [...waiter.own] : [...waiter.blockers];
      while (todo.length) {
        if (--budget < 0) return [];
        const id = todo.pop(), target = nodes.get(id);
        if (seen.has(id)) continue;
        seen.add(id);
        // Other sign-offs have their own questions. A deferred parent
        // still parks its child even if the parent needs this gate.
        if (humanGate(target?.issue)) continue;
        if (!behind.has(id) || (target === waiter.above && target.issue.status === 'deferred')) {
          reasons.add(id);
          continue;
        }
        // This blocker needs us too. Look through it for independent work.
        for (const next of target.blockers) todo.push(next);
        for (const child of target.children || []) todo.push(child);
      }
      if (!reasons.size) return [];
      first ||= [...reasons];
    }
    // A standalone gate may still have inherited preparation.
    return first || gate.blockers.filter(id => (gate.above?.issue.status === 'deferred' && gate.above.issue.id === id) ||
      (!behind.has(id) && !humanGate(nodes.get(id)?.issue)));
  };
}

export function boardOf(issues, statuses = {}, now = Date.now(), budget = 5_000_000) {
  const byId = new Map(issues.map(i => [i.id, i])), nodes = hierarchy(issues, byId);
  const category = i => Object.hasOwn(statuses, i.status) ? statuses[i.status] : '';
  const done = i => i.status === 'closed' || category(i) === 'done';
  const frozen = i => i.status === 'deferred' || category(i) === 'frozen';
  // A waits-for edge follows the target's direct children. Beads counts
  // pinned children as neither open work nor a completion for any-children.
  const hasOpen = new Set(), hasClosed = new Set(), hasWork = new Set();
  for (const child of issues) {
    const id = parent(child);
    if (!id || child.status === 'pinned') continue;
    if (!humanGate(child) && !cleared(child)) hasWork.add(id);
    (child.status === 'closed' ? hasClosed : hasOpen).add(id);
  }
  function waitsFor(target, metadata) {
    let rule;
    try { rule = metadata && JSON.parse(metadata); }
    catch { /* Like bd, default to all children for unreadable metadata. */ }
    // Beads can fold a separate blocks edge into this one.
    if ((rule?.also_blocks === true || rule?.also_blocks === 'true') && !cleared(target)) return true;
    return hasOpen.has(target.id) && !(rule?.gate === 'any-children' && hasClosed.has(target.id));
  }

  for (const node of nodes.values()) {
    const i = node.issue;
    const ids = new Set(), approvals = new Set();
    for (const d of i.dependencies || []) {
      if (!['blocks', 'conditional-blocks', 'waits-for'].includes(d.type)) continue;
      const id = d.depends_on_id, target = byId.get(id);
      if (humanGate(target)) (nodes.get(id).targets ||= []).push(i);
      if (target && (d.type === 'waits-for' ? !waitsFor(target, d.metadata) : cleared(target))) continue;
      ids.add(id);
      if (target && d.type === 'waits-for' && hasOpen.has(id) && !hasWork.has(id)) approvals.add(id);
    }
    node.own = [...ids];
    for (const id of node.above?.holds || []) ids.add(id);
    // A dependency on a descendant keeps the epic open without holding up
    // the very work it needs. Only outside blockers pass down to children.
    const outside = id => {
      const target = nodes.get(id);
      return !target || target.start < node.start || target.start >= node.end;
    };
    node.holds = cleared(i) ? [] : [...ids].filter(outside);
    // A deferral hides only direct children in bd ready.
    if (node.above?.issue.status === 'deferred') ids.add(node.above.issue.id);
    node.blockers = [...ids];
    // A waits-for edge can clear while its target stays parked. If only
    // human children remain, they can release work outside that family.
    if (approvals.size && !done(i) && !frozen(i) && i.status !== 'pinned' &&
      node.blockers.every(id => humanGate(byId.get(id)) || approvals.has(id))) {
      for (const id of approvals) nodes.get(id).needsSignOff = true;
    }
  }
  const preparation = gateSearch(nodes, done, frozen, budget);
  const work = issues.filter(i => {
    if (i.status === 'pinned') return false;
    if (i.issue_type === 'gate' && i.await_type) return humanGate(i);
    // Keep agent traffic in the dependency graph so blockers still have names.
    if (i.labels?.includes('human')) return true;
    if (['agent', 'role', 'message'].includes(i.issue_type)) return false;
    return !i.ephemeral || !['heartbeat', 'ping'].includes(i.wisp_type);
  });
  const used = new Set();
  const cards = work.map(i => {
    const state = done(i) ? 'done' : humanGate(i) || frozen(i) || i.status === 'open' || category(i) === 'active' ? 'todo' : 'doing';
    const step = state === 'doing' ? steps.get(i.status) || i.status : '';
    if (step) used.add(step);
    const node = nodes.get(i.id), signOff = humanGate(i);
    const ids = signOff && !done(i) && !frozen(i) ? preparation(node) : node.blockers;
    const waiting = done(i) || frozen(i) || (signOff && ids.length) ? null : question(i);
    const reason = i.close_reason?.trim();
    const summary = reason && !/^(?:closed|done|responded|dismissed.*|all steps complete)\.?$/i.test(reason)
      ? reason : (i.description || '').trim().split(/\n\s*\n/)[0];
    const url = i.external_ref;
    const card = {
      id: i.id, title: signOff ? gateTitle(node) : title(i), state, step, group: node.group, summary, waiting,
      working: !waiting && live(i, now), startedAt: step ? date(i.started_at) : undefined, finishedAt: date(i.closed_at),
      links: /^https?:\/\//i.test(url) && URL.canParse(url) ? [{ url, label: url }] : [], evidence: { files: [] },
    };
    let namedGate = false;
    if (!done(i) && ids.length) card.after = ids.map(id => {
      const target = byId.get(id);
      if (humanGate(target)) {
        if (namedGate) return null;
        namedGate = true;
      }
      if (target?.issue_type === 'gate' && target.await_type) return gates.get(target.await_type) || 'other work';
      if (target && cleared(target)) return 'the remaining work under ' + title(target);
      return target ? title(target) : id;
    }).filter(Boolean);
    return card;
  });
  const ordered = [...steps.values()].filter(step => used.delete(step));
  return { steps: [...ordered, ...[...used].sort()], cards, ideas: 0 };
}

const localOnly = 'AgentTales only reads Beads projects kept on this computer, in embedded or server mode';
const damaged = 'Check that you can open .beads/metadata.json in this project';
const failed = "Beads couldn't read this project. Run bd list there to see why";
const home = p => path.join(p.path, '.beads');
const detects = folder => fs.statSync(path.join(folder, '.beads/metadata.json'), { throwIfNoEntry: false })?.isFile() === true;
const loopback = host => !host || ['localhost', '127.0.0.1', '::1'].includes(host);

function settings(p) {
  const dir = home(p);
  let text, meta, env;
  try {
    text = bounded(path.join(dir, 'metadata.json'), 1e6);
    meta = JSON.parse(text);
    const file = path.join(dir, '.env');
    env = fs.existsSync(file) ? bounded(file, 1e6) : '';
    if (!meta || typeof meta !== 'object') throw Error();
  } catch { throw Error(damaged); }
  const server = meta.dolt_mode === 'server';
  const hosts = env.matchAll(/^\s*(?:export\s+)?BEADS_DOLT_SERVER_HOST\s*[:=]\s*([^\r\n]*)/gim);
  const ambiguous = Object.keys(meta).some(k => /^(backend|dolt_mode|dolt_server_host)$/i.test(k) && k !== k.toLowerCase());
  if (ambiguous || (!server && meta.dolt_mode !== 'embedded') || (meta.backend && meta.backend !== 'dolt') ||
      !loopback(meta.dolt_server_host) || !loopback(process.env.BEADS_DOLT_SERVER_HOST) ||
      [...hosts].some(m => !loopback(m[1].trim().replace(/^['"]|['"]$/g, ''))) ||
      /^\s*(?:export\s+)?(?:BD_DB|BEADS_DB|BD_REMOTE|BD_ALLOW_(?:REMOTE_)?MIGRATE)\s*[:=]/im.test(env) ||
      fs.existsSync(path.join(dir, 'redirect')) || fs.lstatSync(dir).isSymbolicLink()) throw Error(localOnly);
  return { server, dir, text };
}

// A read touches mtimes. A server write can grow just the journal, leaving the manifest intact.
function signature({ dir, text, server }) {
  const root = path.join(dir, server ? 'dolt' : 'embeddeddolt'), parts = [text];
  try {
    if (server) {
      const port = path.join(dir, 'dolt-server.port');
      parts.push(fs.existsSync(port) ? bounded(port, 1e6) : '');
    }
    for (const db of fs.readdirSync(root)) {
      const noms = path.join(root, db, '.dolt/noms');
      if (!fs.existsSync(noms)) continue;
      parts.push(db, bounded(path.join(noms, 'manifest'), 1e6));
      for (const file of fs.readdirSync(noms, { withFileTypes: true })) {
        if (file.isFile()) parts.push(file.name, fs.statSync(path.join(noms, file.name))?.size);
      }
    }
  } catch { return null; } // A compaction may have moved files. Poll until the layout is usable again.
  return parts.length > 2 ? JSON.stringify(parts) : null;
}

function command(p) {
  const root = fs.realpathSync(p.path);
  function outside(file) {
    const rel = path.relative(root, file);
    return rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel);
  }
  const dirs = [], name = process.platform === 'win32' ? 'bd.exe' : 'bd';
  let program;
  for (const dir of [...(process.env.PATH || '').split(path.delimiter), path.dirname(process.execPath),
    '/opt/homebrew/bin', '/usr/local/bin', path.join(os.homedir(), '.local/bin'), path.join(os.homedir(), 'go/bin')]) {
    if (!path.isAbsolute(dir) || !outside(dir)) continue;
    try {
      if (!outside(fs.realpathSync(dir))) continue;
      dirs.push(dir);
      if (program) continue;
      let file = fs.realpathSync(path.join(dir, name));
      if (!outside(file)) continue;
      // Skip npm's launcher so a timeout kills bd itself.
      if (path.basename(file) === 'bd.js') file = fs.realpathSync(path.join(path.dirname(file), name));
      if (!outside(file) || !fs.statSync(file).isFile()) continue;
      fs.accessSync(file, fs.constants.X_OK);
      program = file;
    } catch { /* Try the next installation. */ }
  }
  if (!program) throw Error('Install Beads 1.3 or later to see this project');
  return { program, dirs };
}

function problem(message) {
  if (/binary expects/i.test(message)) return 'Run bd list in this project. Its data needs an update and Beads will say how';
  if (/knows up to/i.test(message)) return 'Update Beads. This project was last used with a newer version';
  if (/no beads database/i.test(message)) return "This copy has no Beads issues. Add the project's main folder instead";
  if (/no Dolt server port|connect|dial tcp/i.test(message)) return "Start this project's database with bd dolt start";
  return failed;
}

async function run(p, args, limit = 30000, discovery) {
  const { server, dir } = settings(p), { program, dirs } = command(p);
  const env = guarded();
  for (const key of Object.keys(env)) {
    if (server && /^BEADS_DOLT_SERVER_(USER|PASSWORD|PORT)$/.test(key)) continue;
    if (/^(BD_|BEADS_|PATH$|GIT_(DIR|WORK_TREE|INDEX_FILE)$)/i.test(key)) delete env[key];
  }
  Object.assign(env, {
    PATH: dirs.join(path.delimiter), BEADS_DIR: dir, BD_JSON_ENVELOPE: '1', BD_DISABLE_METRICS: '1',
    BD_NO_HOOKS: '1', BD_NO_PERSONAL_REMOTES: '1', BD_DOLT_LOCAL_ONLY: 'true', BD_BACKUP_ENABLED: 'false',
    // Even --readonly can refresh and stage issues.jsonl on older Beads.
    BD_EXPORT_AUTO: 'false',
  });
  // Project settings can select a server even when metadata says embedded.
  env.BEADS_DOLT_SERVER_HOST = '127.0.0.1';
  const checked = process.platform === 'win32' ? null : supervised(env, dirs);
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.timeout(limit);
    const child = execFile(program, args, { cwd: p.path, env: checked?.env || env, signal, windowsHide: true, maxBuffer: 256 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (discovery) discovery.delete(child);
        if (checked?.stopped()) return reject(Error('This project’s Git settings run a program. Use bd there yourself'));
        if (signal.aborted) return reject(Object.assign(Error('Beads took too long to answer. AgentTales will try again'), { timedOut: true }));
        if (error?.killed || error?.signal || error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
          return reject(Object.assign(Error(failed), { uncertain: true }));
        if (error) return reject(Error(problem(stderr + stdout)));
        if (!args.includes('--json')) return resolve();
        let output;
        try { output = JSON.parse(stdout); } catch { return reject(Error(failed)); }
        const data = output?.data ?? output;
        if (output?.error || data?.error) return reject(Error(problem(stdout)));
        resolve(data);
      });
    child.stdin?.end();
    discovery?.add(child);
  });
}

const copies = new Map();
function copy(p) {
  if (!copies.has(p.key)) copies.set(p.key, { revision: 0 });
  return copies.get(p.key);
}

async function load(p, c, limit, discovery) {
  c.start = Date.now();
  try {
    c.signature = signature(settings(p));
    // --include-infra covers both wisps and hidden types that can carry human questions.
    const issues = await run(p, ['--readonly', 'list', '--all', '--include-gates', '--include-infra', '--limit', '0', '--json'], limit, discovery);
    if (!Array.isArray(issues) || issues.some(i => typeof i?.id !== 'string' || !i.id || typeof i.status !== 'string' || !i.status ||
      (i.dependencies != null && (!Array.isArray(i.dependencies) || i.dependencies.some(d => !d?.depends_on_id))))) throw Error(failed);
    let statuses = {};
    if (issues.some(i => !standard.has(i.status))) {
      const result = await run(p, ['--readonly', 'statuses', '--json'], limit, discovery);
      statuses = Object.fromEntries((result.custom_statuses || []).map(s => [s.name, s.category]));
    }
    if (c.problem || JSON.stringify(c.issues) !== JSON.stringify(issues) || JSON.stringify(c.statuses) !== JSON.stringify(statuses)) c.revision++;
    Object.assign(c, { issues, statuses, problem: null, leases: issues.filter(i => i.heartbeat_at) });
  } catch (error) {
    if (c.problem !== error.message) c.revision++;
    c.problem = error.message;
  }
}

function refresh(p, c, limit, discovery) {
  return c.running ||= load(p, c, limit, discovery).finally(() => { c.running = null; });
}

async function find({ folders }, { wait = 8000, limit } = {}) {
  const projects = folders.filter(detects).map(folder => ({ key: 'beads:' + folder, name: path.basename(folder), path: folder }));
  const fresh = projects.filter(p => !copy(p).start);
  if (fresh.length) {
    const children = new Set();
    let timer;
    const loaded = Promise.all(fresh.map(p => refresh(p, copy(p), limit, children)));
    await Promise.race([loaded, new Promise(resolve => { timer = setTimeout(resolve, wait); })]);
    clearTimeout(timer);
    // Let the dashboard finish a slow read. A one-shot command can exit now.
    if (children.size) {
      for (const child of children) {
        child.unref();
        child.stdout.unref();
        child.stderr.unref();
      }
      const stop = () => { for (const child of children) child.kill(); };
      process.once('beforeExit', stop);
      loaded.then(() => process.off('beforeExit', stop));
    }
  }
  return projects;
}

function stamp(p) {
  const c = copy(p), sig = signature(settings(p)), now = Date.now();
  if (sig !== c.signature || now - c.start >= (c.problem || !sig ? 15000 : 300000)) refresh(p, c);
  return JSON.stringify([sig, c.revision, c.leases?.filter(i => live(i, now)).length]);
}

const list = new Intl.ListFormat('en-GB');
function read(p) {
  settings(p);
  const c = copy(p);
  if (c.problem) throw Error(c.problem);
  if (!c.issues) throw Error('Beads is still reading this project. It will appear by itself');
  let board;
  try { board = boardOf(c.issues, c.statuses); }
  catch (cause) { throw Error(failed, { cause }); }
  // The page shows only the title for upcoming work. Keep the full list on the card.
  for (const card of board.cards) if (card.after) {
    const names = card.after.slice(0, 3);
    if (card.after.length > 3) names.push((card.after.length - 3) + ' more');
    card.title += ' — after ' + list.format(names);
  }
  return board;
}

// A reply can be recorded before human respond fails to close the issue.
// Look for the reference even on errors, and again after a restart.
async function checkComment(p, card, ref, limit) {
  const result = await run(p, ['--readonly', 'show', '--include-comments', '--json', '--', card.id], limit);
  const issue = result.find(i => i.id === card.id);
  if (!issue?.comments?.some(c => c.text?.includes('Reference ' + ref + ')'))) return null;
  const receipt = { state: 'sent', say: issue.status === 'closed' ? 'Your reply is on the closed issue in Beads.'
    : 'Your comment is in Beads. The issue is still open.' };
  const receipts = copy(p).receipts ||= new Map();
  receipts.set(ref, receipt);
  if (receipts.size > 300) receipts.delete(receipts.keys().next().value);
  return receipt;
}

function arrived(p, card, ref) {
  const c = copy(p);
  if (c.receipts?.has(ref)) return c.receipts.get(ref);
  if (!card) {
    if (c.issues?.some(i => i.description?.includes('Reference ' + ref + ')')))
      return { state: 'sent', say: 'Your feedback is in Beads as a deferred issue.' };
    return null;
  }
  if (c.checkedAt !== c.revision) {
    c.checkedAt = c.revision;
    c.checked = new Set();
  }
  if (!c.checked.has(ref)) {
    c.checked.add(ref);
    checkComment(p, card, ref).catch(() => c.checked.delete(ref));
  }
  return null;
}

async function fresh(p, limit) {
  const c = copy(p);
  if (c.running) await c.running;
  await refresh(p, c, limit);
  if (c.problem) throw Error(c.problem);
  return c;
}

async function answer(p, card, text, ref, limit) {
  const version = await run(p, ['--readonly', 'version', '--json'], limit);
  const [, major, minor] = /^v?(\d+)\.(\d+)/.exec(version?.version) || [];
  if (!(major > 1 || (Number(major) === 1 && minor >= 3))) throw Error('Use Beads 1.3 or later to answer here');
  // Older versions can upgrade the database on a write. Check compatibility read-only first.
  await fresh(p, limit);
  if (card) {
    const current = read(p).cards.find(i => i.id === card.id);
    if (!current?.waiting || JSON.stringify(current.waiting) !== JSON.stringify(card.waiting))
      throw Error('It changed in Beads. Read it again');
  }
  const message = `${text}\n\n(Sent by the project's owner from AgentTales. Reference ${ref})`;
  const args = !card ? ['create', '--json', '--status=deferred', '--type=task', '--description=' + message, '--', ('Feedback: ' + text.replace(/\s+/g, ' ')).slice(0, 120)]
    : card.waiting.act ? ['comment', '--json', '--', card.id, message]
    : ['human', 'respond', '--response=' + message, '--', card.id];
  let error, receipt;
  try { await run(p, ['--sandbox', '--actor', 'AgentTales', ...args], limit); }
  catch (e) { error = e; }
  try {
    await fresh(p, limit);
    if (!card) receipt = arrived(p, null, ref);
  } catch { /* A comment can still be checked separately. */ }
  if (card) {
    try { receipt = await checkComment(p, card, ref, limit); }
    catch { if (error) error.uncertain = true; }
  }
  if (receipt) return receipt;
  if (error) {
    if (error.timedOut) error.uncertain = true;
    throw error;
  }
  return { state: 'unsure', say: 'Check Beads before sending again. The reply could not be confirmed.' };
}

export default {
  id: 'beads', name: 'Beads', order: 30, detects, find, stamp, read,
  start: 'With bd installed, run {add} in the project folder that contains .beads.',
  canAnswer: true, answer, arrived,
  goes: {
    card: 'Goes on the issue in Beads. A question closes with your reply and anything else stays open. No agent starts.',
    feedback: 'Becomes a deferred issue in Beads. No agent starts.',
  },
};

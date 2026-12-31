/** GitHub is opt-in. Only folders the owner adds under our own home count. */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import os from 'node:os';
import { home, loadConfig } from '../config.js';
import { approvalColumn } from '../choices.js';
import { tidy, TYPES } from '../shipped.js';

const host = 'https://github.com/';
const ownerName = /^\w[\w-]{0,99}$/;
function repository(folder) {
  const root = path.resolve(home(), 'github');
  const parts = path.relative(root, folder).split(path.sep);
  if (parts.length !== 2 || !ownerName.test(parts[0]) || !/^[\w.-]{1,100}$/.test(parts[1]) || /^\.+$/.test(parts[1])) return null;
  try {
    for (const dir of [root, path.dirname(folder), folder]) if (!fs.lstatSync(dir).isDirectory()) return null;
    return parts.join('/').toLowerCase();
  } catch { return null; }
}

const clean = text => (text || '').replace(/[\p{Cc}\p{Bidi_Control}]/gu, '').trim();
// The first opener wins. A backtick inside a comment cannot start code, and
// markers in code are literal. An unmatched opener must not hide a question.
const code = /(?<!`)(`+)(?!`)(?:(?!\r?\n[ \t]*\r?\n)[\s\S])*?(?<!`)\1(?!`)/;
const image = /!\[[^\]]*\]\([^)]*\)/;
const tag = /<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/;
const markup = hidden => new RegExp([code, hidden, image, tag].map(r => r.source).join('|'), 'gi');
// The summary may end inside a hidden note. The question excerpt always reaches the end.
const descriptionMarkup = markup(/<!--[\s\S]*?(?:-->|$)/);
const commentMarkup = markup(/<!--(?:(?:(?!<!--)[\s\S])*?-->)?/);

function visible(text, pattern = descriptionMarkup) {
  // Bound formatting, and remove signed picture links even in code.
  return text.slice(0, 4000).trim()
    .replace(pattern, (match, ticks) => ticks ? match : '')
    .replace(/https?:\/\/[^\s`<>]*user-images\.githubusercontent\.com[^\s`<>]*/gi, '');
}
const plain = text => clean(text).replace(/^(feat|fix|chore|docs|refactor|test|perf)(\([^)]*\))?!?:\s*/i, '').replace(/^./, c => c.toUpperCase());

function commentTail(body) {
  // Start on a whole line. A closed HTML comment can straddle the cut.
  let start = Math.max(0, body.length - 4000);
  if (start && body[start - 1] !== '\n') {
    start = body.indexOf('\n', start) + 1;
    if (!start) return '';
  }
  if (start) {
    const close = body.indexOf('-->', start);
    const open = close < 0 ? -1 : body.lastIndexOf('<!--', close);
    if (open < start && open > body.lastIndexOf('-->', start - 1)) {
      // Check the earlier opener in context, even when the report is long.
      const from = Math.max(0, open - 2000);
      const context = body.slice(from, from + 4000);
      if ([...context.matchAll(commentMarkup)].some(m => m.index === open - from)) start = close + 3;
    }
  }
  return visible(body.slice(start), commentMarkup);
}

// Reduce the reply before saving. In particular, never keep raw bodies or author profiles.
export function item(x, pr, repo) {
  const comment = x.comments?.nodes.at(-1);
  let question;
  if (comment && (['OWNER','MEMBER','COLLABORATOR'].includes(comment.authorAssociation) || comment.author?.__typename === 'Bot')) {
    const detail = commentTail(comment.body);
    const text = clean([...detail.matchAll(/^Needs (?:you|owner|input):[ \t]*(.+)$/gim)].at(-1)?.[1]);
    if (text) question = { text, detail: detail.split('\n').map(clean).join('\n').trim(), since: comment.createdAt };
  }
  const row = {
    number: x.number, pr, title: plain(x.title), state: x.state, reason: x.stateReason,
    group: clean(x.milestone?.title || x.parent?.title), summary: clean(tidy(visible(x.body || '')).split('\n')[0]).slice(0, 600),
    updated: x.updatedAt, finished: pr ? x.mergedAt : x.closedAt, question,
  };
  if (pr) {
    const bot = x.author?.__typename === 'Bot' && !/^(dependabot|renovate)(\[bot\])?$/i.test(x.author.login);
    row.closes = x.closingIssuesReferences.nodes.filter(i => i.repository.nameWithOwner.toLowerCase() === repo).map(i => i.number);
    if (x.state === 'MERGED') {
      row.attachments = /user-attachments\/assets|user-images\.githubusercontent\.com/i.test(x.body);
      row.pictures = x.files?.nodes.some(f => f.changeType !== 'DELETED' && media(f.path));
    }
    row.draft = x.isDraft;
    row.review = !!x.viewerLatestReviewRequest;
    row.merge = !x.isDraft && !!(x.viewerDidAuthor || bot) && (!x.reviewDecision || x.reviewDecision === 'APPROVED');
  }
  return row;
}

const start = /^(to ?do|backlog|new|ready|triage|up next|next|planned|inbox|no status)$/i;
const finish = /^(done|completed?|closed|shipped|released|merged)$/i;
function action(rows, step, permission, project) {
  const asked = rows.find(r => r.question && r.state === 'OPEN');
  if (asked) return { ...asked.question, act: 'Answer in a comment on ' + (asked.pr ? 'pull request ' : 'issue ') + asked.number + ', on GitHub.' };
  if (approvalColumn(step) || /^(blocked$|waiting|needs |owner)/i.test(step))
    return { text: step, links: project?.address?.startsWith(host) ? [{ label: project.title, url: project.address }] : [], act: "When it's settled, move it on in the Project on GitHub." };
  const review = rows.find(r => r.review);
  if (review) return { text: 'Your review was requested', act: 'Look at pull request ' + review.number + ' on GitHub and give your review there.' };
  const merge = rows.find(r => r.merge);
  if (merge && ['ADMIN','MAINTAIN','WRITE'].includes(permission))
    return { text: 'Ready to merge?', act: 'Look at pull request ' + merge.number + " and merge it on GitHub if you're happy." };
  return null;
}

export function board(p, c) {
  const columns = c.project?.columns || {}, options = c.project?.steps || [];
  const first = options.some(s => start.test(s)) ? null : options[0];
  const middle = s => s && s !== first && !start.test(s) && !finish.test(s);
  const steps = options.filter(middle), cards = [];
  const pending = new Set(waitingForPictures(c).map(r => r.number));
  const done = x => x.state !== 'OPEN' || finish.test(columns[x.number]);
  const rows = c.items.filter(x => x.state === 'OPEN' || (x.pr ? x.state === 'MERGED' : x.reason === 'COMPLETED'));
  const issues = new Map(rows.filter(x => !x.pr).map(x => [x.number, x]));
  const attached = new Map(), joined = new Set();
  for (const pr of rows) if (pr.pr) {
    for (const n of pr.closes) {
      const issue = issues.get(n);
      if (!issue || done(issue) !== (pr.state === 'MERGED')) continue;
      if (!attached.has(n)) attached.set(n, []);
      attached.get(n).push(pr);
      joined.add(pr);
    }
  }
  for (const x of rows) {
    if (joined.has(x)) continue;
    const all = [x, ...attached.get(x.number) || []], pr = all.find(r => r.pr);
    // The collector settles old cards on first sight, even when there are no files.
    if (all.some(r => pending.has(r.number))) continue;
    const files = all.flatMap(r => evidence(p, c, r)).slice(0, 6);
    const column = columns[x.number] || columns[pr?.number];
    const step = done(x) ? '' : middle(column) ? column : pr ? (pr.draft ? 'Draft' : 'In review') : '';
    const label = r => (r.pr ? 'Pull request ' : 'Issue ') + r.number;
    cards.push({
      id: String(x.number), title: x.title || label(x), group: x.group, step,
      state: done(x) ? 'done' : step ? 'doing' : 'todo', working: false,
      finishedAt: done(x) ? x.finished || pr?.finished || x.updated : undefined,
      summary: (pr?.state === 'MERGED' && pr.summary) || x.summary,
      waiting: done(x) ? null : action(all, step, c.permission, c.project),
      links: all.map(r => ({ label: label(r), url: host + p.repo + (r.pr ? '/pull/' : '/issues/') + r.number })),
      evidence: { files },
    });
  }
  const used = new Set(cards.map(c => c.step).filter(Boolean));
  for (const s of ['Draft', 'In review', ...used]) if (used.has(s) && !steps.includes(s)) steps.push(s);
  return { steps, cards, ideas: 0 };
}

function when(ms) {
  const date = new Date(ms);
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString() ? time :
    date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + ', ' + time;
}
function about(repo, c) {
  if (!c?.looked) return 'Reads ' + repo + ' from GitHub.';
  const notes = [c.projectProblem, c.pictureProblem];
  const n = waitingForPictures(c).length;
  if (n) notes.push(n + (n === 1 ? ' finished card is waiting for pictures.' : ' finished cards are waiting for pictures.'));
  if (c.todo?.length) notes.push('Still reading older cards.');
  for (const [kind, count] of Object.entries(c.totals || {})) {
    const limit = buckets.find(b => b.name === kind)?.max;
    if (count > limit) notes.push('Showing the newest ' + limit + ' of ' + count.toLocaleString('en-GB') + ' ' + kind + '.');
  }
  const description = c.description?.replace(/([^.!?])$/, '$1.');
  return [description, 'Last looked at GitHub at ' + when(c.looked) + '.', ...notes].filter(Boolean).join(' ');
}

const file = f => path.join(f, 'board.json');
const copies = new Map(), given = new Map();
function copy(folder) {
  try {
    const stat = fs.lstatSync(file(folder), { throwIfNoEntry: false });
    if (!stat) return { stamp: 'none', data: null };
    const stamp = stat.ino + '-' + stat.mtimeMs + '-' + stat.size;
    if (copies.get(folder)?.stamp !== stamp) {
      const data = stat.isFile() && JSON.parse(fs.readFileSync(file(folder), 'utf8'));
      if (data?.v !== 1 || !Array.isArray(data.items) || data.items.some(row =>
        !Number.isSafeInteger(row?.number) || typeof row.title !== 'string' ||
        (row.pr && !Array.isArray(row.closes)) || (row.state === 'MERGED' && !row.finished))) throw Error();
      copies.set(folder, { stamp, data });
    }
    return copies.get(folder);
  } catch { return { stamp: 'broken' }; }
}

export default {
  id: 'github', name: 'GitHub', order: 80,
  start: 'Make the folder ~/.agenttales/github/OWNER/REPOSITORY and run {add} there. This one goes online.',
  detects: folder => !!repository(folder),
  find(config) {
    const projects = new Map();
    for (const f of config.folders) {
      const repo = repository(f);
      if (!repo || projects.has(repo)) continue;
      const key = 'github:' + repo, { data } = copy(f);
      if (config.projects?.[key]?.hidden) given.delete(f);
      projects.set(repo, { key, repo, path: f, name: path.basename(f), about: about(repo, data),
        links: [{ label: 'Repository', url: host + repo }, ...(data?.project?.address ? [{ label: data.project.title, url: data.project.address }] : [])] });
    }
    for (const f of copies.keys()) if (!config.folders.includes(f)) { copies.delete(f); given.delete(f); }
    return [...projects.values()];
  },
  stamp(p) {
    const { stamp, data } = copy(p.path);
    if (due(p, data)) look(p).catch(() => {});
    return stamp + (data?.problem && given.get(p.path) === data.looked ? '|' + data.problem : '');
  },
  read(p) {
    if (repository(p.path) !== p.repo) throw Error('The folder for this repository is gone. Make it again to keep reading it');
    const { data } = copy(p.path);
    if (!data || (!data.looked && !data.problem)) throw Error(data !== undefined ? 'GitHub hasn’t been read yet. Leave AgentTales open for a minute' :
      'The copy of this repository is damaged. It will be read again');
    // Watch retains its previous cards on error. On restart supply those cards
    // first and change the stamp so the next poll also delivers the warning.
    if (data.problem && (!data.looked || given.get(p.path) === data.looked)) throw Error(data.problem);
    const result = board(p, data);
    given.set(p.path, data.looked);
    return result;
  },
};

// Only these read documents can be sent. All variable values travel separately.
export const queries = Object.freeze({
  issues: `query($o:String!,$r:String!,$states:[IssueState!],$after:String,$size:Int!){
  rateLimit{cost remaining limit resetAt}
  repository(owner:$o,name:$r){nameWithOwner description url viewerPermission
    issues(first:$size,after:$after,states:$states,orderBy:{field:UPDATED_AT,direction:DESC}){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{number title body state stateReason url createdAt updatedAt closedAt
        milestone{title} parent{number title}
        comments(last:1){nodes{body createdAt authorAssociation author{__typename login}}}}}}}`,
  pullRequests: `query($o:String!,$r:String!,$states:[PullRequestState!],$after:String,$size:Int!){
  rateLimit{cost remaining limit resetAt}
  repository(owner:$o,name:$r){
    pullRequests(first:$size,after:$after,states:$states,orderBy:{field:UPDATED_AT,direction:DESC}){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{number title body state isDraft url createdAt updatedAt mergedAt reviewDecision
        viewerDidAuthor viewerLatestReviewRequest{id} author{__typename login} milestone{title}
        closingIssuesReferences(first:10){nodes{number repository{nameWithOwner}}}
        files(first:50){nodes{path changeType}}
        comments(last:1){nodes{body createdAt authorAssociation author{__typename login}}}}}}}`,
  picture: `query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){bodyHTML}}}`,
});

// All repositories use the same gh account. A retry deadline applies to
// every look in this process, even ones already waiting in the queue.
let pause;
const minute = 60000, trouble = 'GitHub is having trouble';
const signedOut = 'gh is signed out of GitHub. Run gh auth login';
const install = "Install GitHub's gh command and run gh auth login";
const unavailable = "This repository can't be found. It may have moved, or your gh login can't see it";
function failure(message, delay, status) {
  return Object.assign(Error(message), { safe: true, delay, status });
}
function command() {
  if ('AGENTTALES_GH' in process.env) {
    if (path.isAbsolute(process.env.AGENTTALES_GH)) return process.env.AGENTTALES_GH;
    throw failure(install, minute);
  }
  const dirs = [...(process.env.PATH || '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin', path.join(os.homedir(), '.local/bin')];
  for (const dir of dirs.filter(path.isAbsolute)) {
    const f = path.join(dir, process.platform === 'win32' ? 'gh.exe' : 'gh');
    if (fs.statSync(f, { throwIfNoEntry: false })?.isFile()) return f;
  }
  throw failure(install, minute);
}
function environment() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^(GH_HOST|GH_REPO|GH_DEBUG|DEBUG|GH_FORCE_TTY|CLICOLOR_FORCE|GH_PAGER|PAGER)$/i.test(key)) delete env[key];
  return { ...env, GH_TELEMETRY: 'false', GH_NO_UPDATE_NOTIFIER: '1', GH_NO_EXTENSION_UPDATE_NOTIFIER: '1', GH_PROMPT_DISABLED: '1' };
}

function enabled(p) {
  if (repository(p.path) !== p.repo) return false;
  const config = loadConfig();
  return config.folders.includes(p.path) && !config.projects[p.key]?.hidden;
}

function response(out, error) {
  if (error?.code === 'ENOENT') throw failure(install, minute);
  if (error?.code === 4) throw failure(signedOut, minute);
  const status = Number(out.match(/^HTTP\/[\d.]+ (\d+)/)?.[1]);
  if (!status || error?.killed) throw failure("GitHub can't be reached");
  const [head, ...rest] = out.split(/\r?\n\r?\n/);
  const headers = Object.fromEntries(head.split(/\r?\n/).slice(1).map(line => {
    const i = line.indexOf(':');
    return [line.slice(0, i).toLowerCase(), line.slice(i + 1).trim()];
  }));
  let body;
  try { body = JSON.parse(rest.join('\n\n')); } catch { /* Not every error has a body. */ }
  if (status === 401) throw failure(signedOut, minute);
  const errors = body?.errors || [], rate = body?.data?.rateLimit;
  const remaining = Number(headers['x-ratelimit-remaining'] ?? rate?.remaining);
  const low = remaining < Number(headers['x-ratelimit-limit'] ?? rate?.limit) / 5;
  const limited = msg => /rate limit/i.test(msg);
  if (status === 429 || low || remaining === 0 || headers['retry-after'] ||
      errors.some(e => e.type === 'RATE_LIMITED' || limited(e.message)) || limited(body?.message)) {
    const reset = Number(headers['x-ratelimit-reset']) * 1000 || Date.parse(rate?.resetAt);
    const delay = Math.min(65 * minute, Math.max(minute, Number(headers['retry-after']) * 1000 || reset - Date.now() || minute));
    const reason = low || remaining === 0 ?
      "GitHub's hourly limit is " + (remaining > 0 ? 'nearly used up' : 'used up') :
      'GitHub has temporarily limited requests';
    throw failure(reason + ', so AgentTales will look again at ' + when(Date.now() + delay), delay, 429);
  }
  if (status === 404 || errors.some(e => e.type === 'NOT_FOUND')) throw failure(unavailable, 15 * minute, 404);
  if (status === 403 || errors.some(e => e.type === 'FORBIDDEN'))
    throw failure("GitHub won't let gh read this repository. Open it in your browser to check", 15 * minute, 403);
  if (status !== 304 && (status !== 200 || error || !body || errors.length)) throw failure(trouble, null, status);
  return { body, headers, status };
}

// Never interpret arguments, headers or URLs supplied by an issue as gh options.
export async function ask(p, request) {
  const { query, method, path: endpoint, etag, variables = {} } = request;
  const args = ['api', '--hostname', 'github.com'];
  if (Object.values(queries).includes(query) && !method && !endpoint) {
    args.splice(1, 0, 'graphql');
    args.push('-i', '-f', 'query=' + query);
    const [o, r] = p.repo.split('/');
    for (const [key, value] of Object.entries({ ...variables, o, r })) {
      if (!['o','r','after','states[]','size','n'].includes(key)) throw Error('Unknown read variable');
      if (value == null) continue;
      const numeric = key === 'n' || key === 'size';
      if (numeric && !Number.isSafeInteger(value)) throw Error('Invalid read number');
      args.push(numeric ? '-F' : '-f', key + '=' + value);
    }
  } else if (method === 'GET' && !query && /^(orgs|users|repos)\/[\w./?=&%-]+$/.test(endpoint) && !/[\r\n]/.test(etag)) {
    args.push('--method', 'GET', '-i');
    if (etag) args.push('-H', 'If-None-Match: ' + etag);
    args.push(endpoint);
  } else throw Error('GitHub accepts only the known read requests');
  if (!enabled(p)) throw Error('Repository removed');
  if (pause?.home === home() && pause.until > Date.now())
    throw failure(pause.message, pause.until - Date.now(), 429);
  const gh = command();
  const { out, error } = await new Promise(resolve => {
    const child = execFile(gh, args, { cwd: os.homedir(), env: environment(), timeout: 30000, maxBuffer: 64 * 1024 ** 2, windowsHide: true },
      (error, out) => resolve({ error, out }));
    child.stdin?.end();
  });
  try { return response(out, error); }
  catch (e) {
    if (e.status === 429) pause = { home: home(), until: Date.now() + e.delay, message: e.message };
    throw e;
  }
}

const buckets = [
  { kind: 'issues', state: 'OPEN', max: 500, name: 'open issues' },
  { kind: 'issues', state: 'CLOSED', max: 300, name: 'closed issues' },
  { kind: 'pullRequests', state: 'OPEN', max: 300, name: 'open pull requests' },
  { kind: 'pullRequests', state: 'MERGED', max: 300, name: 'merged pull requests' },
];
const matches = (row, b) => row.pr === (b.kind === 'pullRequests') && row.state === b.state;
function due(p, c) {
  if (projectStamp(p) !== c?.setting) return true;
  return !c || !c.next || c.next <= Date.now() || c.next > Date.now() + 65 * minute;
}
function save(p, c) {
  if (!enabled(p)) return;
  const tmp = file(p.path) + '.' + process.pid + '.new';
  fs.writeFileSync(tmp, JSON.stringify(c), { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, file(p.path));
}

async function pages(p, c, budget) {
  // Round robin gives a useful first page of each kind before its older pages.
  // Rebuild older copies that shared a single timestamp across both lists.
  const full = !c.full || typeof c.since === 'string' || Date.now() - c.full >= 86400000;
  if (!c.todo?.length || !c.nextSince) {
    c.todo = full ? buckets.map(b => ({ ...b })) : [{ kind: 'issues' }, { kind: 'pullRequests' }];
    c.pending = full ? [] : c.items;
    c.nextSince = {};
    c.started = Date.now() - minute;
    if (full) c.totals = {};
  }
  const rows = new Map(c.pending.map(r => [r.number, r]));
  while (c.todo.length && budget.left > 0) {
    const task = c.todo.shift();
    const { kind, state, after } = task;
    budget.left--;
    const { body } = await ask(p, { query: queries[kind], variables: { 'states[]': state, after, size: c.size || 50 } });
    const repo = body.data.repository, page = repo[kind];
    if (typeof page?.pageInfo?.hasNextPage !== 'boolean' || !Array.isArray(page.nodes) || !Number.isInteger(page.totalCount)) throw failure(trouble);
    if (kind === 'issues') {
      c.description = clean(repo.description);
      c.permission = repo.viewerPermission;
    }
    if (state) c.totals[task.name] = page.totalCount;
    let older = false;
    for (const node of page.nodes) {
      const pr = kind === 'pullRequests';
      if (!Number.isSafeInteger(node?.number) || !Number.isFinite(Date.parse(node.updatedAt)) ||
          !['OPEN','CLOSED', ...(pr ? ['MERGED'] : [])].includes(node.state) ||
          (node.state === 'MERGED' && !Number.isFinite(Date.parse(node.mergedAt)))) throw failure(trouble);
      // A later request may already include changes the earlier one missed.
      // Keep the first timestamp per list, even across multiple batches. If
      // the first page was empty, never advance past the start of this look.
      const updated = Date.parse(node.updatedAt);
      c.nextSince[kind] ??= Math.min(updated, c.started);
      if (!state && updated < c.since?.[kind]) { older = true; break; }
      const row = item(node, pr, p.repo);
      rows.set(row.number, row);
    }
    task.count = (task.count || 0) + page.nodes.length;
    if (page.pageInfo.hasNextPage && !older && (!task.max || task.count < task.max)) {
      const cursor = page.pageInfo.endCursor;
      if (!cursor || cursor === after) throw failure(trouble);
      c.todo.push({ ...task, after: cursor });
    }
  }
  c.pending = [...rows.values()].sort((a,b) => b.updated.localeCompare(a.updated));
  if (c.todo.length && c.full) return; // Keep yesterday's complete copy during a rebuild.
  c.items = buckets.flatMap(b => c.pending.filter(row => matches(row,b)).slice(0,b.max));
  c.looked = new Date().toISOString();
  if (!c.todo.length) {
    if (full) c.full = Date.now();
    c.since = c.nextSince;
    delete c.nextSince;
    delete c.started;
    delete c.pending;
  }
}

async function refresh(p) {
  if (!enabled(p)) return;
  const { data } = copy(p.path);
  if (!due(p, data)) return;
  const old = data || { v: 1, items: [] };
  const setting = projectStamp(p);
  save(p, { ...old, setting, next: Date.now() + 2 * minute });
  const c = structuredClone(old), budget = { left: 8 };
  try {
    const resumePictures = c.more && !c.partial;
    if (!c.more) await pages(p, c, budget);
    c.setting = setting;
    c.more = false;
    if (!c.todo?.length && !resumePictures) await project(p, c, budget);
    if (!c.todo?.length && !c.more && !budget.delay) await pictures(p, c, budget);
    c.fails = 0;
    c.problem = null;
    c.next = c.todo?.length || c.more ? 0 : Date.now() + (budget.delay || 2 * minute);
    save(p, c);
  } catch (e) {
    const fails = (old.fails || 0) + 1;
    let problem = e.safe ? e.message : trouble;
    if (old.looked) problem += '. This is the copy from ' + when(old.looked);
    const next = Date.now() + (e.delay || minute * Math.min(15, 2 ** (fails - 1)));
    const size = [502,504].includes(e.status) ? 25 : old.size;
    save(p, { ...old, setting, fails, problem, next, size });
  }
}

let queue = Promise.resolve();
const running = new Map();
export function look(p) {
  if (!running.has(p.path)) {
    const task = queue.then(() => refresh(p)).finally(() => running.delete(p.path));
    queue = task.catch(() => {});
    running.set(p.path, task);
  }
  return running.get(p.path);
}

const projectFile = p => path.join(p.path, 'project.txt');
function projectStamp(p) {
  try {
    const stat = fs.lstatSync(projectFile(p));
    return stat.mtimeMs + '-' + stat.size;
  } catch { return undefined; }
}
function projectAddress(p) {
  try {
    const stat = fs.lstatSync(projectFile(p));
    if (!stat.isFile() || stat.size > 500) return;
    return fs.readFileSync(projectFile(p), 'utf8').trim()
      .match(/^https:\/\/github\.com\/(orgs|users)\/(\w[\w-]{0,99})\/projects\/([1-9]\d*)(?:\/views\/\d+)?\/?$/);
  } catch { return; }
}
const stepName = name => clean(name.raw.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]/gu, ''));

// Keep a Project's last complete set of columns separate from the issue copy.
// A 304 reuses just that page, including the cursor leading to the next page.
async function project(p, c, budget) {
  const match = c.setting && projectAddress(p);
  delete c.projectProblem;
  if (match?.[0] !== c.project?.address) delete c.project;
  if (match?.[0] !== c.partial?.address) delete c.partial;
  if (!match) {
    if (c.setting) c.projectProblem = 'project.txt needs the address of a GitHub Project, such as https://github.com/orgs/acme/projects/3';
    return;
  }
  const [address, type, owner, number] = match;
  const root = type + '/' + owner + '/projectsV2/' + number;
  const old = c.project;
  const next = c.partial ||= { address, title: old?.title, pages: [] };
  async function get(suffix, etag) {
    budget.left--;
    return ask(p, { method: 'GET', path: root + suffix, etag });
  }
  try {
    if (!next.title && budget.left) next.title = clean((await get('')).body.title) || 'Project';
    if (!next.steps && budget.left) {
      const { body, headers, status } = await get('/fields?per_page=100', old?.etag);
      if (status === 304) Object.assign(next, { id: old.id, steps: old.steps, etag: old.etag });
      else {
        const field = body.find(f => f.name === 'Status' && f.data_type === 'single_select');
        if (!Number.isSafeInteger(field?.id)) throw Error();
        next.id = field.id;
        next.steps = field.options.map(o => stepName(o.name)).filter(Boolean);
        next.etag = headers.etag;
      }
    }
    while (budget.left && next.pages.length < 10) {
      const after = next.pages.at(-1)?.after;
      const suffix = '/items?per_page=100&q=' + encodeURIComponent('repo:' + p.repo + ' is:open') +
        '&fields=' + next.id + (after ? '&after=' + encodeURIComponent(after) : '');
      const previous = old?.pages.find(page => page.suffix === suffix);
      const { body, headers, status } = await get(suffix, previous?.etag);
      if (status === 304) next.pages.push(previous);
      else {
        const columns = {};
        for (const row of body) {
          if (!['Issue','PullRequest'].includes(row.content_type) || !Number.isSafeInteger(row.content?.number)) continue;
          const name = row.fields.find(f => f.id === next.id)?.value?.name;
          if (name) columns[row.content.number] = stepName(name);
        }
        const link = headers.link?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
        next.pages.push({ suffix, columns, etag: headers.etag, after: link && new URL(link).searchParams.get('after') });
      }
      if (!next.pages.at(-1).after) break;
    }
    if (!next.pages.length || (next.pages.at(-1).after && next.pages.length < 10)) { c.more = true; return; }
    next.columns = Object.assign({}, ...next.pages.map(page => page.columns));
    c.project = next;
    delete c.partial;
  } catch (e) {
    delete c.partial;
    if (e.status === 429) budget.delay = e.delay;
    c.projectProblem = [403,404].includes(e.status) ?
      "That Project can't be found, or gh may not read it. If it's yours, run gh auth refresh -s read:project" :
      "The Project couldn't be read. " + (e.safe ? e.message : trouble) + '.';
  }
}

export const pictureHosts = Object.freeze(['private-user-images.githubusercontent.com', 'user-images.githubusercontent.com']);
const maxBytes = 20 * 1024 ** 2;
const media = name => /^(image|video)\//.test(TYPES[path.extname(name).toLowerCase()]);
function waitingForPictures(c) {
  return c.items.filter(r => r.pr && r.state === 'MERGED')
    .sort((a,b) => b.finished.localeCompare(a.finished)).slice(0,100)
    .filter(r => (r.attachments || r.pictures) && !c.media?.[r.number]?.settled);
}
function evidence(p, c, row) {
  if (!row.pr || !Number.isSafeInteger(row.number)) return [];
  return (c.media?.[row.number]?.files || []).filter(name => /^[\w-]+\.\w+$/.test(name) && media(name))
    .map(name => ({ name, file: path.join(p.path, 'pictures', String(row.number), name) }));
}

// A suffix or HTTP type alone is not enough to publish an untrusted file.
function extension(bytes) {
  const head = bytes.toString('latin1', 0, 16);
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return '.png';
  if (head.startsWith('\xff\xd8\xff')) return '.jpg';
  if (/^GIF8[79]a/.test(head)) return '.gif';
  if (head.startsWith('RIFF') && head.slice(8,12) === 'WEBP') return '.webp';
  if (head.startsWith('\x1a\x45\xdf\xa3')) return '.webm';
  if (head.slice(4,8) === 'ftyp') {
    if (/^avi[fs]/.test(head.slice(8))) return '.avif';
    return head.slice(8,12) === 'qt  ' ? '.mov' : '.mp4';
  }
}
function keep(p, number, record, label, type, bytes) {
  const ext = extension(bytes);
  if (!ext || TYPES[ext] !== type || bytes.length > maxBytes || !enabled(p)) return;
  const words = label.replace(/[^\w-]+/g, '-').slice(0,70) || 'picture';
  const name = (record.files.length + 1) + '-' + words + ext;
  let folder = p.path;
  for (const part of ['pictures', String(number)]) {
    folder = path.join(folder, part);
    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { mode: 0o700 });
    if (!fs.lstatSync(folder).isDirectory()) throw Error();
  }
  const target = path.join(folder, name), tmp = target + '.' + process.pid + '.new';
  fs.writeFileSync(tmp, bytes, { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, target);
  record.files.push(name);
}

async function attachments(p, number, record) {
  const { body } = await ask(p, { query: queries.picture, variables: { n: number } });
  const html = body.data.repository.pullRequest.bodyHTML;
  let tries = 0, failed = false;
  for (const [tag] of html.matchAll(/<(?:img|video|source)\b[^>]*>/gi)) {
    const src = tag.match(/\ssrc=["']([^"']+)["']/i)?.[1]?.replaceAll('&amp;', '&');
    if (!src || !URL.canParse(src)) continue;
    const url = new URL(src);
    if (url.protocol !== 'https:' || url.username || url.password || !pictureHosts.includes(url.host)) continue;
    if (record.files.length >= 6 || ++tries > 6 || !enabled(p)) break;
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000), credentials: 'omit' });
      if (!response.ok) throw Error();
      const type = response.headers.get('content-type')?.split(';')[0];
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > maxBytes) break;
        chunks.push(chunk);
      }
      if (size <= maxBytes) keep(p, number, record, tag.match(/\salt=["']([^"']*)/i)?.[1] || 'picture', type, Buffer.concat(chunks));
    } catch { failed = true; }
  }
  if (failed && !record.files.length) throw Error();
}

// Match shipped.js on the full Git path before taking six and dropping directories.
const NOT_RESULT = /before|\bold\b|baseline|diagnostic|reject|fail|mock|reference|pasted|probe|mask|icon|stale|(^|\/)(assets|addons|tools|node_modules|vendor|public|static|source|sources)\//i;

// Resume a list of blobs without repeating a file listing or saving a signed URL.
async function pictures(p, c, budget) {
  c.media ||= {};
  delete c.pictureProblem;
  const pending = waitingForPictures(c);
  for (const row of pending.slice(0,5)) {
    if (!budget.left) { c.more = true; break; }
    const number = row.number, record = c.media[number] ||= { files: [], fails: 0 };
    const root = 'repos/' + p.repo + '/';
    const get = suffix => {
      budget.left--;
      return ask(p, { method: 'GET', path: root + suffix });
    };
    try {
      if (row.attachments && !record.checked) {
        budget.left--;
        await attachments(p, number, record);
        record.checked = true;
      }
      if (row.pictures && record.files.length < 6) {
        if (!record.blobs) {
          if (!budget.left) { c.more = true; break; }
          const { body } = await get('pulls/' + number + '/files?per_page=100');
          record.blobs = body.filter(f => f.status !== 'removed' && media(f.filename) && !NOT_RESULT.test(f.filename) && /^[a-f0-9]{40}$/.test(f.sha))
            .slice(0,6 - record.files.length).map(f => ({ sha: f.sha, name: path.basename(f.filename) }));
        }
        while (record.blobs.length && budget.left) {
          const { sha, name } = record.blobs[0];
          const { body } = await get('git/blobs/' + sha);
          const ext = path.extname(name);
          if (body.encoding === 'base64') keep(p, number, record, path.basename(name, ext), TYPES[ext.toLowerCase()], Buffer.from(body.content, 'base64'));
          record.blobs.shift();
        }
        if (record.blobs.length) { c.more = true; break; }
      }
      record.settled = true;
    } catch (e) {
      c.pictureProblem = 'Some pictures could not be read.';
      if (e.status === 429) {
        budget.delay = e.delay;
        c.pictureProblem += ' ' + e.message + '.';
        break;
      }
      if (++record.fails >= 3) record.settled = true;
    }
  }
}

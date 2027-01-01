import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import github, { item, board } from '../../src/boards/github.js';
import { boards } from '../../src/boards/index.js';
import { saveConfig } from '../../src/config.js';
import { serve } from '../../src/server.js';
import { Watch } from '../../src/watch.js';
import { cli, room } from '../help.js';
import { shared } from './shared.js';

const missing = path.resolve(import.meta.dirname, 'no-such-gh');
process.env.AGENTTALES_GH = missing;
const folder = d => path.join(d, 'home/github/hill/maps');
const config = d => ({ folders: [folder(d)], projects: {} });
const file = d => path.join(folder(d), 'board.json');
const date = '2025-01-01T00:00:00Z', repo = 'hill/maps';
const issue = (number, extra) => ({ number, title: 'Sails', state: 'OPEN', updatedAt: date, ...extra });
const pull = (number, closes = [], extra) => issue(number, {
  closingIssuesReferences: { nodes: closes.map(number => ({ number, repository: { nameWithOwner: repo } })) },
  ...extra,
});
const done = { state: 'CLOSED', closedAt: date, stateReason: 'COMPLETED' };
const merged = { state: 'MERGED', mergedAt: date };
const items = (...rows) => rows.map(x => item(x, !!x.closingIssuesReferences, repo));
function write(d, rows, extra) {
  fs.mkdirSync(folder(d), { recursive: true });
  fs.writeFileSync(file(d), JSON.stringify({ v: 1, next: Date.now() + 600000, looked: date, items: rows, ...extra }));
}
const usual = d => write(d, items(issue(1), issue(2, done), pull(3, [], { viewerLatestReviewRequest: {} })));
shared(github, {
  config, usual, empty: d => write(d, []), change: d => write(d, items(issue(4))),
  broken: d => fs.writeFileSync(file(d), '{'),
  huge: (d, n) => write(d, Array.from({ length: n }, (_, i) => item(issue(i + 1), false, repo))),
});

test('only an explicitly added folder two levels below github is a repository', t => {
  const d = room(t), f = folder(d);
  usual(d);
  const elsewhere = path.join(d, 'clone');
  fs.mkdirSync(path.join(elsewhere, '.git'), { recursive: true });
  fs.writeFileSync(path.join(elsewhere, '.git/config'), '[remote "origin"]\nurl = https://github.com/hill/maps');
  fs.mkdirSync(path.join(f, 'extra'));
  fs.symlinkSync(elsewhere, f + 'link', 'junction');
  fs.writeFileSync(f + 'file', '');
  for (const bad of [elsewhere, path.dirname(f), f + '/extra', f + '/../..', f + 'link', f + 'file'])
    assert.equal(github.detects(bad), false, bad);
  assert.ok(github.detects(f));
  assert.equal(github.find({ folders: [f, f, elsewhere] }).length, 1);
  assert.equal(cli(['add', f]).code, 0);
  assert.match(cli(['status']).out, /1 of 3 done/);
  assert.equal(cli(['remove', 'maps']).code, 0);
  assert.doesNotMatch(cli(['status']).out, /1 of 3/);
});

test('a restarted page receives the copy and then its warning, including after hiding', async t => {
  const d = room(t), problem = "GitHub can't be reached";
  write(d, items(issue(1)), { problem });
  saveConfig(config(d));
  const w = new Watch();
  await w.find();
  const s = w.state.get('maps');
  const server = await serve(w, { port: 0 });
  t.after(() => server.close());
  const page = async () => {
    w.read(s);
    return (await fetch('http://127.0.0.1:' + server.address().port + '/api/projects/maps')).json();
  };
  assert.equal((await page()).total, 1);
  const stale = await page();
  assert.equal(stale.problem, problem);
  assert.equal(stale.cards[0].id, '1');
  assert.match(stale.about, /Last looked at GitHub/);
  write(d, items(issue(3, done)), { looked: '2025-01-02T00:00:00Z', problem });
  assert.equal((await page()).done, 1);
  assert.equal((await page()).problem, problem);
  github.find({ ...config(d), projects: { [s.project.key]: { hidden: true } } });
  assert.equal(github.read(s.project).cards.length, 1);
  usual(d);
  assert.equal((await page()).problem, null);
  write(d, [], { looked: null, problem });
  assert.throws(() => github.read(s.project), /can't be reached/);
});

const render = (rows, extra) => board({ repo, path: '/' }, { items: items(...rows), ...extra });
test('completed, dropped, merged and open cards keep the right dates, words, steps and links', () => {
  const { cards, steps } = render([
    issue(1, { title: 'feat: \u001bsail\u202es', parent: { title: 'Hull' } }),
    issue(2, done), issue(3, { ...done, stateReason: 'NOT_PLANNED' }), issue(4, { ...done, stateReason: 'DUPLICATE' }),
    issue(5, { title: '' }), issue(6), issue(7), issue(8), issue(9), issue(10),
    pull(11, [1], { isDraft: true }), pull(12, [2], { ...merged, body: '# Result\n<!-- note -->\n<img src="bad">Dry!\n\nmore' }),
    pull(13, [], { state: 'CLOSED' }), pull(14, [5], merged), pull(15, [2]), pull(16, [], { isDraft: true }),
    pull(17, [9]), pull(18, [], { milestone: { title: 'River' }, ...merged }),
  ], { project: { steps: ['Up Next', 'Testing', 'Building', 'Shipped'], columns: { 6: 'Up Next', 7: 'Shipped', 8: 'Building', 9: 'Testing', 10: 'Extra' } } });
  assert.deepEqual(steps, ['Testing', 'Building', 'Draft', 'In review', 'Extra']);
  const by = Object.fromEntries(cards.map(c => [c.id, c]));
  assert.deepEqual(Object.values(by).map(c => [c.id, c.state, c.step]), [
    ['1','doing','Draft'], ['2','done',''], ['5','todo',''], ['6','todo',''], ['7','done',''],
    ['8','doing','Building'], ['9','doing','Testing'], ['10','doing','Extra'], ['14','done',''],
    ['15','doing','In review'], ['16','doing','Draft'], ['18','done',''],
  ]);
  assert.equal(by[1].title, 'Sails');
  assert.equal(by[5].title, 'Issue 5');
  assert.equal(by[1].group, 'Hull');
  assert.equal(by[18].group, 'River');
  assert.equal(by[14].finishedAt, date);
  assert.equal(by[2].finishedAt, date);
  assert.equal(by[2].summary, 'Dry!');
  assert.deepEqual(by[2].links.map(l => l.label), ['Issue 2', 'Pull request 12']);
  assert.ok(cards.every(c => !c.working && c.links.every(l => l.url.startsWith('https://github.com/'))));
});

test('only trusted questions, owner columns, requested reviews and eligible merges ask for action on GitHub', () => {
  const question = (authorAssociation, author) => ({ comments: { nodes: [{
    authorAssociation, author, body: 'Context\nNeeds owner: Red or blue?', createdAt: date,
  }] } });
  const bot = login => ({ __typename: 'Bot', login });
  const mine = { viewerDidAuthor: true };
  const rows = [
    issue(1, question('MEMBER')), issue(2, question('NONE')), issue(3, question('NONE', bot('boat'))),
    issue(4), issue(5, { ...done, ...question('OWNER') }), pull(6, [1], { viewerLatestReviewRequest: {} }),
    pull(7, [], { viewerLatestReviewRequest: {} }), pull(8, [], mine), pull(9, [], { ...mine, isDraft: true }),
    pull(10, [], { author: bot('boat') }), pull(11, [], { author: bot('dependabot[bot]') }),
    pull(12, [], { ...mine, reviewDecision: 'CHANGES_REQUESTED' }), pull(13, [], { author: bot('renovate') }),
  ];
  const { cards } = render(rows, { permission: 'WRITE', project: { steps: ['Ready', 'Approval'], columns: { 4: 'Approval' } } });
  const waiting = cards.filter(c => c.waiting);
  assert.deepEqual(waiting.map(c => c.id), ['1','3','4','7','8','10']);
  assert.equal(waiting[0].waiting.text, 'Red or blue?');
  for (const [i, pattern] of [/comment/, /comment/, /move/, /review/, /merge/, /merge/].entries()) {
    assert.match(waiting[i].waiting.act, pattern);
    assert.equal(waiting[i].waiting.choices, undefined);
  }
  assert.equal(render([pull(1, [], mine)], { permission: 'READ' }).cards[0].waiting, null);
});

import * as reader from '../../src/boards/github.js';

// Reduced from gh api -i on the public Backlog.md repository. Keep the states,
// order and closing relationships. All words, dates, ids and people are made up.
const recordedIssues = ['Anchor', 'Rain', 'Oars', 'Sunset', 'Wind', 'Lake', 'Stars', 'Moon'].map((title, i) =>
  issue(i + 1, { title, body: 'Show the ' + title.toLowerCase() + '.', createdAt: date,
    stateReason: null, closedAt: null, milestone: null, parent: null, comments: { nodes: [] },
    url: 'https://github.com/hill/maps/issues/' + (i + 1), ...([3,4,6,7].includes(i) ? done : {}) }));
const author = { __typename: 'User', login: 'sailor' };
const recordedPulls = [[2],[3],[6],[4],[5],[8,7]].map((closes, i) =>
  pull(9 + i, closes, { title: 'Build ' + (i + 1), body: 'Sail on', isDraft: false, createdAt: date,
    url: 'https://github.com/hill/maps/pull/' + (9 + i), mergedAt: null, reviewDecision: null,
    viewerDidAuthor: false, viewerLatestReviewRequest: null, author, milestone: null,
    files: { nodes: [{ path: 'lake.js', changeType: 'MODIFIED' }] },
    comments: { nodes: [{ body: 'Done', createdAt: date, authorAssociation: 'NONE', author }] },
    ...(i > 2 ? merged : {}) }));
const reply = (body, headers = '', code = 200) => ({ out: 'HTTP/2.0 ' + code + ' OK\n' + headers + '\n' + JSON.stringify(body), exit: code === 200 ? 0 : 1 });
function page(kind, nodes, cursor = null, rate = {}) {
  return reply({ data: { rateLimit: { cost: 1, remaining: 4500, limit: 5000, resetAt: date, ...rate },
    repository: { nameWithOwner: 'hill/maps', description: 'Maps for walkers', viewerPermission: 'READ',
      [kind]: { totalCount: nodes.length, pageInfo: { hasNextPage: !!cursor, endCursor: cursor }, nodes } } } });
}
const issues = (...args) => page('issues', ...args);
const pulls = (...args) => page('pullRequests', ...args);
const full = [issues(recordedIssues.filter(x => !x.closedAt)), issues(recordedIssues.filter(x => x.closedAt)),
  pulls(recordedPulls.slice(0, 3)), pulls(recordedPulls.slice(3))];
const recent = [issues(recordedIssues), pulls(recordedPulls)];
const unwanted = ['GH_HOST','GH_REPO','GH_DEBUG','DEBUG','GH_FORCE_TTY','CLICOLOR_FORCE','GH_PAGER','PAGER'];

// Use Node as the executable on every platform. The preload only answers "api".
const standIn = `const fs = require('node:fs'), path = require('node:path');
if (path.basename(process.argv[1] || '') === 'api') {
  const file = name => path.join(__dirname, name);
  const args = ['api', ...process.argv.slice(2)], env = process.env;
  const calls = file('calls');
  const i = fs.existsSync(calls) ? fs.readFileSync(calls,'utf8').trim().split('\\n').length : 0;
  const flags = Object.fromEntries([...JSON.parse(env.CHECK_ENV), 'GH_TELEMETRY','GH_PROMPT_DISABLED','GH_NO_UPDATE_NOTIFIER','GH_NO_EXTENSION_UPDATE_NOTIFIER'].map(k=>[k,env[k]]));
  const busy = fs.existsSync(file('busy'));
  fs.writeFileSync(file('busy'), '');
  fs.appendFileSync(calls, JSON.stringify({args, flags, busy})+'\\n');
  const r = JSON.parse(fs.readFileSync(file('replies')))[i] || {exit: 99};
  if (r.remove) { fs.unlinkSync(path.join(r.remove, "board.json")); fs.rmdirSync(r.remove); }
  if (r.delay) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,40);
  fs.writeSync(1, r.out || '');
  fs.writeSync(2, (r.err || '') + env.GH_TOKEN);
  fs.unlinkSync(file('busy'));
  process.exit(r.exit);
}`;

function fake(t) {
  const env = process.env;
  let d;
  const calls = () => fs.existsSync(path.join(d, 'calls')) ? fs.readFileSync(path.join(d, 'calls'), 'utf8').trim().split('\n').map(JSON.parse) : [];
  t.after(() => {
    process.env = env;
    for (const {args, flags, busy} of calls()) {
      assert.ok(!busy, 'two gh processes overlapped');
      assert.deepEqual(flags, { GH_TELEMETRY: 'false', GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_NO_EXTENSION_UPDATE_NOTIFIER: '1' });
      assert.doesNotMatch(JSON.stringify(args), /secret-example|mutation|--input/i);
      if (args[1] === 'graphql') {
        assert.deepEqual(args.slice(0,6), ['api','graphql','--hostname','github.com','-i','-f']);
        assert.match(args[6], /^query=query\(/);
        assert.ok(Object.values(reader.queries).includes(args[6].slice(6)));
        for (let i = 7; i < args.length; i += 2) {
          assert.match(args[i], /^-[fF]$/);
          assert.match(args[i+1], /^(o|r|states\[\]|after|n|size)=/);
        }
      } else {
        assert.deepEqual(args.slice(0,6), ['api','--hostname','github.com','--method','GET','-i']);
        assert.match(args.at(-1), /^(orgs|users|repos)\//);
        if (args.length !== 7) {
          assert.equal(args.length, 9);
          assert.equal(args[6], '-H');
          assert.match(args[7], /^If-None-Match: /);
        }
      }
    }
  });
  d = room(t);
  fs.mkdirSync(folder(d), {recursive: true});
  const stub = path.join(d,'stand-in.cjs');
  fs.writeFileSync(stub, standIn);
  process.env = { ...env, ...Object.fromEntries(unwanted.map(k => [k, 'unused'])),
    AGENTTALES_GH: process.execPath, NODE_OPTIONS: '--require=' + JSON.stringify(stub),
    CHECK_ENV: JSON.stringify(unwanted), GH_TOKEN: 'secret-example' };
  saveConfig(config(d));
  const p = github.find(config(d))[0], read = () => JSON.parse(fs.readFileSync(file(d)));
  function change(fields) { fs.writeFileSync(file(d), JSON.stringify({ ...read(), ...fields })); }
  function queue(...replies) {
    const f = path.join(d,'replies');
    fs.writeFileSync(f, JSON.stringify([...Array(calls().length).fill(null), ...replies]));
  }
  async function run(...replies) {
    if (fs.existsSync(file(d))) change({ next: 0 });
    queue(...replies);
    await reader.look(p);
    return read();
  }
  return { d, p, calls, read, run, change, queue };
}

for (const method of ['POST','PATCH','PUT','DELETE']) test(method + ' is refused on a valid API path before launch', async t => {
  const { p, calls } = fake(t);
  await assert.rejects(reader.ask(p, { method, path: 'repos/hill/maps/issues' }), /read/i);
  assert.deepEqual(calls(), []);
});

test('the request boundary refuses options and unrecognised documents before launch', async t => {
  const { p, calls } = fake(t);
  for (const request of [{method:'GET', path:'--input'}, {query:'query{viewer{login}}'}])
    await assert.rejects(reader.ask(p, request), /read/i);
  assert.deepEqual(calls(), []);
});

test('recorded public replies produce eight cards, rate-aware refreshes and a daily replacement', async t => {
  const { d, p, run, calls, change } = fake(t);
  const first = await run(...full);
  assert.equal(first.items.length, 14);
  assert.equal(github.read(p).cards.length, 8);
  assert.equal(github.read(p).cards.filter(c => c.state === 'done').length, 4);
  assert.equal(calls().length, 4);
  assert.ok(first.next > Date.now() + 110000);
  await reader.look(p);
  assert.equal(calls().length, 4);
  const old = issue(20, {updatedAt:'2024-01-01T00:00:00Z'});
  await run(issues([old], 'older'), pulls([]));
  assert.equal(calls().length, 6);
  change({ full: 1 });
  const replaced = await run(issues([issue(30)]), issues([]), pulls([]), pulls([]));
  assert.deepEqual(replaced.items.map(x => x.number), [30]);
  assert.doesNotMatch(fs.readFileSync(file(d),'utf8'), /secret-example|Authorization|sailor/);
});

// Limit responses are synthetic, following GitHub's GraphQL rate limits guide.
const secondary = reply({errors:[{message:'You have exceeded a secondary rate limit.'}]});
for (const [why, error, message] of [
  ['offline', {exit:1, err:'Post "https://api.github.com/graphql": connection refused'}, /can't be reached/],
  ['signed out', {exit:4, err:'To get started with GitHub CLI, please run: gh auth login'}, /signed out.*auth login/],
  ['bad credentials', reply({}, '', 401), /signed out/],
  ['primary limit', reply({errors:[{type:'RATE_LIMITED'}]}, 'X-RateLimit-Remaining: 0\n'), /limit.*used up/],
  ['secondary limit', reply({}, 'Retry-After: 240\n', 403), /limit.*again/],
  ['GraphQL secondary limit with HTTP 200', secondary, /limit.*again/],
  ['too many requests', reply({}, '', 429), /limit/],
  ['reserve', issues([], null, {remaining:999}), /nearly used up/],
  ['missing', reply({data:{repository:null}, errors:[{type:'NOT_FOUND'}]}), /can't be found/],
  ['refused', reply({}, '', 403), /won't let/],
  ['GraphQL refusal with HTTP 200', reply({errors:[{type:'FORBIDDEN'}]}), /won't let gh read this repository/],
  ['server', reply({}, '', 503), /having trouble/],
  ['bad JSON', {exit:0, out:'HTTP/2.0 200 OK\n\n{'}, /having trouble/],
  ['partial data', reply({errors:[{}],data:{repository:{}}}), /having trouble/],
  ['missing gh', null, /Install GitHub/],
]) test(why + ' keeps the last good copy beside a plain message until recovery', async t => {
  const { d, run, calls } = fake(t);
  write(d, items(issue(1)), { full: Date.now(), since: { issues: Date.parse(date) } });
  const w = new Watch();
  await w.find();
  const s = w.state.get('maps');
  w.read(s);
  if (!error) process.env.AGENTTALES_GH = missing;
  const began = Date.now();
  const c = await run(error);
  w.read(s);
  assert.match(s.problem, message);
  assert.match(s.problem, /copy from/);
  assert.equal(c.looked, date);
  assert.equal(s.board.cards.length, 1);
  assert.equal(calls().length, error ? 1 : 0);
  assert.ok(c.next >= began + (why === 'secondary limit' ? 240000 : 60000));
  assert.doesNotMatch(JSON.stringify(c), /secret-example/);
  process.env.AGENTTALES_GH = process.execPath;
  t.mock.method(Date, 'now', () => c.next + 1);
  await run(...recent);
  w.read(s);
  assert.equal(s.problem, null);
  assert.equal(s.board.cards.length, 8);
});

test('first read continues after eight requests and does not overlap another repository', async t => {
  const { d, p, run, queue, calls, read } = fake(t);
  const first = await run(...Array.from({length:8}, (_,i) => (i % 4 < 2 ? issues : pulls)([], 'cursor'+i)));
  assert.equal(calls().length, 8);
  assert.ok(first.todo.length);
  assert.match(github.find(config(d))[0].about, /Still reading/);
  const other = folder(d)+'2';
  fs.mkdirSync(other);
  saveConfig({ folders: [folder(d), other], projects: {} });
  queue(...[...full, ...full].map(x => ({...x,delay:true})));
  await Promise.all([reader.look(p), reader.look(github.find({folders:[other]})[0])]);
  assert.equal(calls().length, 16);
  assert.ok(read().full);
});

test('removing the folder during a request stops the look without recreating it', async t => {
  const { d, p, queue, calls } = fake(t);
  const gone = folder(d);
  queue({ ...full[0], remove: gone });
  await reader.look(p);
  assert.equal(calls().length, 1);
  assert.ok(!fs.existsSync(gone));
});

test('a first look in progress never hands over a false empty board', t => {
  const d = room(t);
  write(d, [], { looked: null });
  assert.throws(() => github.read(github.find(config(d))[0]), /hasn’t been read/);
});

// Reduced from the public github/roadmap Project. Changed ids, addresses and
// content, added emoji, a missing status and a second page.
const address = 'https://github.com/orgs/hill/projects/3';
const unchanged = { exit: 1, out: 'HTTP/2.0 304 Not Modified\n\n', err: 'gh: HTTP 304' };
const field = { id: 7, name: 'Status', data_type: 'single_select' };
const options = ['Up Next', '🌊 Exploring', 'Shipped', 'Paused'].map(raw => ({name: {raw}}));
const column = (number, raw) => ({ content_type: 'Issue', content: { number },
  fields: raw ? [{ ...field, value: { name: { raw } } }] : [] });
const projectReplies = [
  reply({title:'Launch'}),
  reply([{ ...field, options }], 'ETag: "steps"\n'),
  reply([column(1, 'Paused'), column(2)], 'ETag: "first"\nLink: <https://api.github.com/organizations/42/projectsV2/3/items?after=two>; rel="next"\n'),
  reply([column(3, '🌊 Exploring')], 'ETag: "last"\n'),
];
test('Project order, empty status, paging, 304s and a refused Project alongside fresh issues', async t => {
  const { d, run, calls, p } = fake(t);
  fs.writeFileSync(path.join(folder(d),'project.txt'), address + '/views/1\n');
  const first = await run(...full, ...projectReplies);
  assert.equal(first.project.title, 'Launch');
  const { steps, cards } = github.read(p);
  assert.deepEqual(steps, ['Exploring','Paused','In review']);
  assert.equal(cards.find(c => c.id === '1').step, 'Paused');
  assert.equal(cards.find(c => c.id === '2').step, 'In review');
  assert.match(calls().at(-1).args.at(-1), /repo%3Ahill%2Fmaps%20is%3Aopen&fields=7&after=two/);
  await run(...recent, unchanged, unchanged, unchanged);
  assert.deepEqual(calls().slice(-3).map(x => x.args.at(-2)), ['If-None-Match: "steps"', 'If-None-Match: "first"', 'If-None-Match: "last"']);
  assert.equal(github.read(p).cards.find(c => c.id === '3').step, 'Exploring');
  const w = new Watch();
  await w.find();
  const s = w.state.get('maps');
  w.read(s);
  const result = await run(issues([issue(42)]), pulls([]), reply({}, '', 404));
  assert.equal(result.problem, null);
  await w.find();
  w.read(s);
  assert.match(w.page(s).about, /Project can't be found.*read:project/);
  assert.ok(w.page(s).cards.some(c => c.id === '42'));
  assert.equal(w.page(s).cards.find(c => c.id === '1').step, 'Paused');
});

test('editing project.txt wakes up a copy, an invalid address never becomes a request', async t => {
  const { d, p, calls, run, queue } = fake(t);
  await run(...full);
  const f = path.join(folder(d), 'project.txt');
  fs.writeFileSync(f, 'https://elsewhere.example/orgs/hill/projects/3');
  queue(...recent);
  await reader.look(p);
  assert.match(github.find(config(d))[0].about, /project.txt needs/);
  assert.equal(calls().length, 6);
  fs.writeFileSync(f, address.replace('orgs', 'users'));
  queue(...recent, ...projectReplies);
  await reader.look(p);
  assert.equal(calls()[8].args.at(-1), 'users/hill/projectsV2/3');
  fs.unlinkSync(f);
  queue(...recent);
  await reader.look(p);
  assert.equal(calls().length, 14);
  assert.ok(!github.read(p).steps.includes('Paused'));
});

import { collect } from '../../src/shipped.js';

const sample = name => fs.readFileSync(path.resolve(import.meta.dirname, '../../examples/ridgeline/pictures', name));
const mediaPull = pull(20, [1], { ...merged, body: 'A race\n\n![Boat](https://github.com/user-attachments/assets/example)',
  files: { nodes: [{path:'images/lake.png', changeType:'ADDED'}] } });
const mediaPages = [issues([]), issues([issue(1,done)]), pulls([]), pulls([mediaPull])];
const html = bodyHTML => reply({data:{repository:{pullRequest:{bodyHTML}}}});
const pictureHost = 'private-user-images.githubusercontent.com';
const sha = 'a'.repeat(40);
test('a late attachment, video and committed picture reach the page even on an old card', async t => {
  const { run, p, d, calls } = fake(t);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push([String(url), options.redirect, options.headers]);
    const movie = String(url).endsWith('/movie');
    return new Response(sample(movie ? 'following-a-route.mp4' : 'maps-with-no-signal.png'), {headers:{'Content-Type':movie ? 'video/mp4' : 'image/png'}});
  });
  const w = new Watch();
  await run(...mediaPages, reply({},'',503));
  await w.find();
  const s = w.state.get('maps');
  w.read(s);
  assert.equal(s.board.cards.length, 0);
  assert.match(s.project.about, /waiting for/);
  await collect(p, s.board.cards);
  const body = '<img alt="../Day on the pond" src="https://' + pictureHost + '/lake?secret=signed&amp;x=1">' +
    '<video src="https://user-images.githubusercontent.com/movie"></video>';
  await run(issues([]), pulls([]), html(body),
    reply([{filename:'../lake.png',status:'added',sha},{filename:'old.png',status:'removed',sha}]),
    reply({encoding:'base64',content:sample('battery-before-and-now.png').toString('base64')}));
  w.read(s);
  assert.deepEqual(requests, [['https://' + pictureHost + '/lake?secret=signed&x=1','error',undefined],
    ['https://user-images.githubusercontent.com/movie','error',undefined]]);
  const files = s.board.cards[0].evidence.files;
  assert.equal(files.length, 3);
  for (const f of files) {
    assert.equal(f.title, undefined);
    assert.equal(path.dirname(f.file), path.join(folder(d),'pictures/20'));
    assert.doesNotMatch(f.name, /\.\./);
  }
  assert.match(calls().at(-1).args.at(-1), /git\/blobs\/a{40}$/);
  assert.doesNotMatch(fs.readFileSync(file(d),'utf8'), /secret|signed|bodyHTML/);
  await collect(p,s.board.cards);
  assert.equal(w.page(s).shipped[0].media.length, 3);
});

test('skip badges, arbitrary origins, credentials, redirects, oversized data and false types', async t => {
  const { p, run } = fake(t);
  const seen = [];
  t.mock.method(globalThis,'fetch', async (url, opts) => {
    const name = new URL(url).pathname;
    seen.push(name);
    if (opts.redirect !== 'error') throw Error('unsafe');
    if (name === '/redirect') return Response.redirect('https://elsewhere.example/');
    const bytes = name === '/large' ? Buffer.alloc(21 * 1024 ** 2) : Buffer.from('<svg></svg>');
    return new Response(bytes, {headers:{'Content-Type':'image/png'}});
  });
  const sources = ['https://camo.githubusercontent.com/badge','https://example.org/pic','http://' + pictureHost + '/http',
    'https://me@' + pictureHost + '/credential','https://' + pictureHost + ':9999/port',
    ...['redirect','large','false'].map(n => 'https://' + pictureHost + '/' + n)];
  const bad = html(sources.map(u => '<img src="' + u + '">').join(''));
  const pages = [...mediaPages.slice(0,3), pulls([{...mediaPull,files:{nodes:[]}}])];
  await run(...pages, bad);
  assert.deepEqual(seen, ['/redirect','/large','/false']);
  for (let i = 0; i < 2 && !github.read(p).cards.length; i++) await run(issues([]), pulls([]), bad);
  assert.deepEqual(github.read(p).cards[0].evidence.files, []);
});

test('three failed picture looks release the card and never hide fresh issues', async t => {
  const { p, run } = fake(t);
  const fail = reply({}, '', 503);
  for (let i = 1; i <= 3; i++) {
    const c = await run(...(i === 1 ? mediaPages : [issues([issue(33)]), pulls([])]), fail);
    assert.equal(c.problem, null);
    const cards = github.read(p).cards;
    assert.equal(cards.some(c => c.id === '1'), i === 3);
    if (i > 1) assert.ok(cards.some(c => c.id === '33'));
  }
});

test('privacy page covers each board, picture host and kind of API request', () => {
  const text = fs.readFileSync(path.resolve(import.meta.dirname, '../../docs/privacy.md'), 'utf8');
  const headings = text.split('\n').filter(line => line.startsWith('## '));
  for (const { name } of boards) assert.ok(headings.includes('## ' + name), 'Missing privacy section for ' + name);
  assert.ok(/4,000 characters[^.]*comment/i.test(text), 'Explain how much of the comment is kept');
  for (const word of ['api.github.com', ...reader.pictureHosts, ...Object.keys(reader.queries),
    'projectsV2','fields','items','pulls','files','git/blobs','agenttales remove','AGENTTALES_GH'])
    assert.ok(text.includes(word), word);
});

import { kangentic } from '../help.js';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

// Loaded before the CLI imports its built-ins. Block a leak even if the test fails.
function monitor() {
  const log = line => fs.appendFileSync(process.env.TRACE_FILE, line + '\n');
  const guard = (obj, key, observe) => {
    const original = obj[key];
    if (original) obj[key] = function(...args) {
      observe(...args);
      return original.apply(this, args);
    };
  };
  function connect(host = 'localhost') {
    log('network ' + host);
    if (!['127.0.0.1','::1','localhost'].includes(host)) throw Error('Non-local connection blocked');
  }
  guard(net.Socket.prototype, 'connect', (first, host) => {
    const options = Array.isArray(first) ? first[0] : first;
    connect(typeof options === 'object' ? options.host : typeof host === 'string' ? host : undefined);
  });
  for (const api of [dns, dns.promises, dns.Resolver.prototype, dns.promises.Resolver.prototype])
    for (const key of Object.getOwnPropertyNames(api)) if (/^(lookup|resolve|reverse)/.test(key)) guard(api, key, connect);
  for (const method of ['send','connect']) guard(dgram.Socket.prototype, method, () => connect('udp'));
  function program(file, args) {
    const name = path.basename(file).toLowerCase().replace(/\.exe$/, '');
    log('start ' + name + ' ' + (Array.isArray(args) ? args.join(' ') : ''));
    if (name === 'curl' || (name === 'git' && args.some(a => /^(fetch|pull|clone|ls-remote|push)$/.test(a))))
      throw Error('Network program blocked');
  }
  guard(cp.ChildProcess.prototype, 'spawn', options => program(options.file, options.args));
  for (const key of ['spawnSync','execFileSync','execSync']) guard(cp, key, program);
  syncBuiltinESMExports();
  if (process.argv[1]?.endsWith('/api') || process.argv[1]?.endsWith('\\api')) {
    log('stand-in gh');
    process.exit(4);
  }
}
const preload = [
  "import fs from 'node:fs'; import path from 'node:path'; import cp from 'node:child_process';",
  "import net from 'node:net'; import dns from 'node:dns'; import dgram from 'node:dgram';",
  "import { syncBuiltinESMExports } from 'node:module';", '(' + monitor + ')();',
].join('\n');

// Allow for the eight-second observation and several cold CLI starts on Windows.
test('real CLI and server stay local until a repository is added, and both controls are detected', {timeout: 40000}, async t => {
  const d = room(t), { db, repo } = kangentic(d);
  db.close();
  fs.appendFileSync(path.join(repo,'.git/config'), '\n[remote "origin"]\nurl = https://github.com/hill/maps\n');
  const local = path.join(d, 'lake');
  fs.mkdirSync(path.join(local, 'backlog/tasks'), {recursive:true});
  fs.writeFileSync(path.join(local, 'backlog/config.yml'), 'project_name: Lake');
  fs.writeFileSync(path.join(local, 'backlog/tasks/task-1.md'), '---\nid: TASK-1\ntitle: Dock\nstatus: Done\n---\n');
  fs.writeFileSync(path.join(repo, 'agenttales.json'), JSON.stringify({name:'Waves',cards:[]}));
  const dock = path.join(d,'dock'), tasks = path.join(dock,'.taskmaster','tasks');
  fs.mkdirSync(tasks, {recursive:true});
  fs.writeFileSync(path.join(tasks,'tasks.json'), JSON.stringify({tasks:[{id:1,title:'Float',status:'pending'}]}));
  fs.mkdirSync(folder(d), {recursive:true}); // Existence alone is not consent.
  const helper = path.join(d, 'monitor.mjs'), log = path.join(d, 'trace');
  fs.writeFileSync(helper, preload);
  fs.writeFileSync(path.join(d,'gh'), '#!/bin/sh\necho "stand-in gh" >> "$TRACE_FILE"\nexit 4\n', {mode:0o700});
  const env = { ...process.env, TRACE_FILE:log, NODE_OPTIONS:'--import=' + pathToFileURL(helper).href,
    PATH: d + path.delimiter + process.env.PATH, AGENTTALES_GH:process.execPath };
  const trace = () => fs.readFileSync(log, 'utf8');
  saveConfig({port: 49123, folders:[local,dock]});
  assert.equal(cli(['add',repo],{ env }).code,0);
  assert.equal(cli(['status'],{ env }).code,0);
  assert.equal(cli(['doctor'],{ env }).code,0);
  const bin = path.resolve(import.meta.dirname,'../../bin/agenttales.js');
  const child = spawn(process.execPath, [bin, '--port','0','--no-open'], {env, stdio:['ignore','pipe','pipe']});
  const end = once(child,'exit');
  try {
    const data = await Promise.race([once(child.stdout,'data'),end]);
    const base = 'http://127.0.0.1:' + String(data[0]).match(/localhost:(\d+)/)?.[1];
    const get = async url => { const r = await fetch(base + url); assert.ok(r.ok); return r; };
    const { projects } = await (await get('/api/projects')).json();
    assert.deepEqual(projects.map(p => p.board).sort(), ['Backlog.md','Kangentic','Task Master','agenttales.json']);
    await get('/');
    for (const p of projects) {
      await get('/p/' + p.slug);
      await get('/api/projects/' + p.slug);
    }
    await wait(8000);
    const lamps = projects.find(p => p.board === 'Kangentic');
    const page = await (await get('/api/projects/' + lamps.slug)).json();
    assert.ok(page.shipped.some(c => c.media.length));
  } finally {
    child.kill();
    await end;
  }
  assert.match(trace(), /start git /);
  assert.doesNotMatch(trace(), /stand-in gh|start (gh|curl) |start git .*\b(fetch|pull|clone|ls-remote|push)\b|network (?!localhost|127\.0\.0\.1|::1)/);
  assert.equal(cli(['add', folder(d)], {env}).code, 0);
  cli(['status'], {env});
  assert.match(trace(), /stand-in gh/);
  const probe = spawn(process.execPath, ['-e', 'fetch("http://192.0.2.1").catch(()=>{})'], {env});
  assert.equal((await once(probe,'exit'))[0],0);
  assert.match(trace(), /network 192\.0\.2\.1/);
});

test('Project actions link to the Project and the check time starts a new sentence', t => {
  const d = room(t);
  write(d, items(issue(1)), { description:'Hill maps', project: {
    address, title:'Launch', columns:{1:'Approval'}, steps:['Ready','Approval'],
  } });
  const p = github.find(config(d))[0];
  const card = github.read(p).cards[0];
  assert.deepEqual(card.waiting.links, [{label:'Launch',url:address}]);
  assert.match(p.about, /Hill maps\. Last looked/);
});

test('a damaged row cannot hide another repository or pass for a good copy', t => {
  const d = room(t);
  write(d, [null]);
  const other = folder(d) + '2';
  fs.mkdirSync(other);
  const projects = github.find({ folders:[folder(d),other] });
  assert.equal(projects.length, 2);
  assert.throws(() => github.read(projects[0]), /damaged/);
});

test('a daily refresh preserves the old board on malformed states, timestamps or pagination', async t => {
  const { d, run } = fake(t);
  write(d, items(issue(1)), { full:1 });
  for (const x of [issue(4,{state:'OTHER'}), issue(2,{updatedAt:'not-a-date'})]) {
    const c = await run(issues([x]), ...full.slice(1));
    assert.match(c.problem, /having trouble/);
    assert.equal(c.items[0].number, 1);
  }
  const c = await run(reply({data:{repository:{issues:{nodes:[], totalCount:1,pageInfo:{}}}}}), ...full.slice(1));
  assert.match(c.problem, /having trouble/);
});

for (const [kind, limited] of [['HTTP 429', reply({},'Retry-After: 120\n',429)], ['GraphQL 200', secondary]])
test(kind + ' exhausted allowance also pauses the next repository in the queue', async t => {
  const { d, p, queue, calls } = fake(t);
  const other = folder(d) + '2';
  fs.mkdirSync(other);
  saveConfig({ folders:[folder(d),other] });
  queue(limited, ...full);
  await Promise.all([reader.look(p), reader.look(github.find({ folders:[other] })[0])]);
  assert.equal(calls().length, 1);
  assert.match(JSON.parse(fs.readFileSync(path.join(other, 'board.json'))).problem, /limit/);
});

test('angle brackets in comparisons, arrows and code survive in questions and details', async t => {
  const { run } = fake(t);
  const examples = [
    ['Loading now takes < 5 ms on the pond.\n\n', 'Keep the short route, or go lake -> river?'],
    ['Wind was < 4 knots.\n\n', 'Race today?', '\n\n> Ada said wait.'],
    ['', 'Limit maps to <5 or >10?'],
    ['', 'Use `<dialog>` or `<details>` for the race card?'],
    ['', 'Return `Map<string>` or `Set<string>`?'],
    ['', 'Show ``<sail>`` in the help?'],
    ['The page has a stray `<!--`.\n\n', 'Remove the `-->` too?'],
    ['I took the stray `<!--` out of the page.\n\n', 'Go lake --> river?'],
    ['', 'Keep the `<!-- maps:start -->` marker in the guide?'],
    ['Don`t.\n\n', 'Use `<dialog>`?'],
  ];
  const rows = examples.map(([before, text, after = ''], i) => issue(i + 1, { comments: { nodes: [{
    body: before + 'Needs owner: ' + text + after, authorAssociation: 'OWNER', createdAt: date,
  }] } }));
  await run(issues(rows), issues([]), pulls([]), pulls([]));
  const w = new Watch();
  await w.find();
  const s = w.state.get('maps');
  w.read(s);
  const page = w.page(s);
  assert.equal(page.problem, null);
  assert.deepEqual(page.cards.map(c => c.waiting?.text), examples.map(([, text]) => text));
  assert.deepEqual(page.cards.map(c => c.waiting.detail), rows.map(r => r.comments.nodes[0].body));
});

test('a hidden question stays hidden when backticks straddle the closing marker', () => {
  const body = '<!-- one `\nNeeds owner: Hidden?\n-->\nAnother `\n\nNeeds you: Keep `<!-- lake -->`?';
  const comments = { nodes: [{ body, authorAssociation: 'OWNER', createdAt: date }] };
  const ask = render([issue(1, { comments })]).cards[0].waiting;
  assert.doesNotMatch(ask.detail, /Hidden/);
  assert.equal(ask.text, 'Keep `<!-- lake -->`?');
});

for (const [prefix, question] of [
  ['Remove `<!--`.', 'Go lake --> river?'],
  ['Remove <!--.', 'Keep `<!-- mast -->`?'],
]) test('a stray marker before a long report cannot hide ' + question, () => {
  const body = prefix + '\n' + 'Draft notes.\n'.repeat(350) + 'Needs owner: ' + question;
  const comments = { nodes: [{ body, authorAssociation: 'MEMBER', createdAt: date }] };
  assert.equal(render([issue(1, { comments })]).cards[0].waiting?.text, question);
});

test('a multiline image tag leaves only the words of the summary', () => {
  const body = '<p align="center">\n<img\n src="https://example.org/boat.png"\n width="10">\n</p>\n\nReal words.';
  assert.equal(item(issue(1, { body }), false, repo).summary, 'Real words.');
});

test('a hidden note that crosses the summary cut stays hidden', () => {
  const body = 'Sails. <!-- draft ' + 'x'.repeat(5000) + '-->';
  assert.equal(item(issue(1, { body }), false, repo).summary, 'Sails.');
});

test('a placeholder in code survives alongside real markup in the summary', () => {
  const body = '<b>Run</b> `race --speed <value>`.<br/> <!-- draft -->' +
    '`https://private-user-images.githubusercontent.com/boat?signed=example`';
  assert.equal(item(issue(1, { body }), false, repo).summary, 'Run race --speed <value>.');
});

test('only a whole line can start a question at the comment cut', () => {
  const body = 'An example: ' + 'Needs owner: Red or blue?\n'.padEnd(4000, 'x');
  const comments = { nodes: [{ body, authorAssociation: 'OWNER', createdAt: date }] };
  assert.ok(!render([issue(1, { comments })]).cards[0].waiting);
});

for (const [reason, report] of [
  ['a long report', 'The hull floats.\n'.repeat(350)],
  ['an unclosed marker', 'I took the stray <!-- out of the page.'],
  ['a settled question', 'Needs owner: Oak or pine?\nWe chose oak.'],
]) test('the page shows the final visible question after ' + reason, async t => {
  const { run } = fake(t);
  const comment = body => ({ comments: { nodes: [{ body, authorAssociation: 'OWNER', createdAt: date }] } });
  const hidden = '<!--\n' + 'Draft notes.\n'.repeat(350) + 'Needs input: Hidden?\n-->';
  const question = 'Needs owner: Red or blue sails?';
  await run(issues([
    issue(1, comment(report + '\n' + question + '\n<!--\nNeeds you: Hidden?\n-->')),
    issue(2, comment(hidden)),
  ]), issues([]), pulls([]), pulls([]));
  const w = new Watch();
  await w.find();
  const s = w.state.get('maps');
  w.read(s);
  const page = w.page(s);
  assert.equal(page.problem, null);
  assert.equal(page.waiting, 1);
  assert.equal(page.you, 'Sails');
  const ask = page.cards.find(c => c.id === '1').waiting;
  assert.equal(ask.text, 'Red or blue sails?');
  assert.ok(ask.detail.includes(question));
  assert.ok(ask.detail.length <= 4000);
  assert.doesNotMatch(ask.detail, /Hidden/);
});

test('a later pull request cannot hide a question or closure between requests', async t => {
  const { p, run } = fake(t);
  const at = n => '2025-01-01T00:10:0' + n + 'Z';
  const changed = issue(1, { updatedAt: at(1), comments: { nodes: [{
    body: 'Needs owner: Red or blue?', authorAssociation: 'OWNER', createdAt: at(1),
  }] } });
  await run(issues([issue(1)]), issues([]), pulls([pull(9, [], { updatedAt: at(2) })]), pulls([]));
  await run(issues([changed]), pulls([pull(9, [], { updatedAt: at(4) })]));
  const card = () => github.read(p).cards.find(c => c.id === '1');
  assert.equal(card().waiting?.text, 'Red or blue?');
  await run(issues([issue(1, { ...done, closedAt: at(3), updatedAt: at(3) })]), pulls([]));
  assert.equal(card().state, 'done');
});

test('a later state page cannot advance the first page mark for either kind', async t => {
  const { p, run } = fake(t);
  const later = '2025-01-01T00:10:02Z', between = '2025-01-01T00:10:01Z';
  await run(issues([issue(1)]), issues([issue(2, { ...done, updatedAt: later })]),
    pulls([pull(9)]), pulls([pull(10, [], { ...merged, updatedAt: later })]));
  await run(issues([issue(1, { title: 'Blue', updatedAt: between })]),
    pulls([pull(9, [], { title: 'Red', updatedAt: between })]));
  const updated = github.read(p).cards.filter(c => c.id === '1' || c.id === '9');
  assert.deepEqual(updated.map(c => c.title), ['Blue','Red']);
});

test('three rate-limited picture requests leave the old card pending until its picture arrives', async t => {
  const { p, run } = fake(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const pr = { ...mediaPull, body: 'A race' };
  const first = [...mediaPages.slice(0, 3), pulls([pr])];
  const update = [issues([]), pulls([])];
  const limited = reply({}, 'X-RateLimit-Remaining: 0\nRetry-After: 1800\n', 403);
  for (let i = 0; i < 3; i++) {
    const c = await run(...(i ? update : first), limited);
    assert.equal(c.next, now + 1800000);
    assert.match(c.pictureProblem, /limit/);
    now += 31 * 60000;
  }
  assert.equal(github.read(p).cards.length, 0);
  await run(...update, reply([{filename:'shots/lake.png',status:'added',sha}]),
    reply({encoding:'base64',content:sample('battery-before-and-now.png').toString('base64')}));
  const [card] = github.read(p).cards;
  assert.equal(card.id, '1');
  assert.equal(card.evidence.files.length, 1);
  assert.deepEqual(fs.readFileSync(card.evidence.files[0].file), sample('battery-before-and-now.png'));
});

test('application assets cannot fill the six picture slots ahead of a result', async t => {
  const { p, run, calls } = fake(t);
  const paths = [...Array.from({length:6}, (_,i) => 'assets/a' + i + '.png'),
    'web/public/banner.png', 'app/static/background.jpg', 'icons/menu.png', 'shots/before.png', 'shots/result.png'];
  const files = paths.map(filename => ({filename, status:'added', sha: filename === 'shots/result.png' ? sha : 'b'.repeat(40)}));
  const pr = { ...mediaPull, body: '', files: { nodes: paths.map(path => ({path, changeType:'ADDED'})) } };
  await run(...mediaPages.slice(0,3), pulls([pr]), reply(files),
    reply({encoding:'base64',content:sample('maps-with-no-signal.png').toString('base64')}));
  const requests = calls().map(c => c.args.at(-1)).filter(a => a.includes('/git/blobs/'));
  assert.deepEqual(requests, ['repos/hill/maps/git/blobs/' + sha]);
  const cards = github.read(p).cards;
  assert.deepEqual(cards[0].evidence.files.map(f => f.name), ['1-result.png']);
  await collect(p, cards);
  assert.equal(new Watch().page({project: { ...p, board:github }, board:github.read(p)}).shipped[0].media.length, 1);
});

test('long issue bodies and comments cannot stall a refresh or hide a late attachment', t => {
  const breaks = 'Wind' + '\n'.repeat(65000) + 'Rain', angles = '<'.repeat(65000);
  const start = performance.now();
  const a = item(issue(1, { body: breaks, comments: {nodes:[{body:angles,authorAssociation:'MEMBER'}]} }), false, repo);
  const b = item(pull(2, [], { ...merged, body: angles + '\nhttps://github.com/user-attachments/assets/example' }), true, repo);
  const elapsed = performance.now() - start;
  t.diagnostic('Long descriptions and comment: ' + elapsed.toFixed(1) + ' ms');
  assert.ok(elapsed < 500, 'Processing two cards took ' + elapsed.toFixed(1) + ' ms');
  assert.equal(a.summary, 'Wind');
  assert.equal(b.attachments, true);
});

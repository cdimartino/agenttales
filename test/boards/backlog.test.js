import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findProjects } from '../../src/boards/index.js';
import { room } from '../help.js';

const none = { projects: {}, folders: [] };
test('Backlog.md: tasks, finished tasks and a summary', async t => {
  const d = room(t), f = path.join(d, 'notes'); fs.mkdirSync(path.join(f, 'backlog/tasks'), { recursive: true }); fs.mkdirSync(path.join(f, 'backlog/completed'));
  fs.writeFileSync(path.join(f, 'backlog/config.yml'), 'project_name: "Notes app"\n');
  const w = (dir, n, status, more = '') => fs.writeFileSync(path.join(f, 'backlog', dir, `task-${n} - x.md`), `---\nid: TASK-${n}\ntitle: 'It''s task ${n}'\nstatus: ${status}\nlabels: []\nreferences:\n  - src/a.ts\n  - https://example.com/a\nupdated_date: '2026-12-01 10:00'\n---\n\n## Description\n\nWhy it matters.\n\n## Final Summary\n${more}\n`);
  w('tasks', 1, 'To Do'); w('tasks', 2, 'In Progress'); w('tasks', 3, 'Done', 'Notes can be searched.\n\nMore detail.'); w('completed', 4, 'Done'); w('tasks', 5, 'Blocked');
  const { projects: [p] } = await findProjects({ ...none, folders: [f] }); assert.equal(p.name, 'Notes app');
  const c = Object.fromEntries(p.board.read(p).cards.map(c => [c.id, c]));
  assert.deepEqual(Object.values(c).map(c => c.state).sort(), ['doing', 'doing', 'done', 'done', 'todo']); assert.equal(c['TASK-3'].summary, 'Notes can be searched.'); assert.equal(c['TASK-3'].finishedAt, '2026-12-01T10:00:00.000Z'); assert.equal(c['TASK-4'].summary, 'Why it matters.');
  assert.equal(c['TASK-1'].title, "It's task 1"); assert.equal(c['TASK-1'].links.length, 1); assert.ok(c['TASK-5'].waiting);
});
test('a blank Backlog.md project name leaves all projects visible', async t => {
  const dir = room(t), folders = ['boats', 'kites'].map(name => path.join(dir, name));
  for (const folder of folders) fill(folder, 0);
  fs.writeFileSync(config(folders[0]), 'project_name: " "\n');
  fs.writeFileSync(config(folders[1]), 'project_name: " Kites "\n');
  const { projects, problems } = await findProjects({ ...none, folders });
  assert.deepEqual(problems, []);
  assert.deepEqual(projects.map(p => p.name), ['boats', 'Kites']);
});

test('frontmatter: folded text, lists and no frontmatter', () => {
  assert.deepEqual(frontmatter('---\na: >-\n  one\n  two\nb: [x, "y"]\n---\nz').data, { a: 'one two', b: ['x', 'y'] }); assert.deepEqual(frontmatter('plain').data, {});
});

import board, { frontmatter } from '../../src/boards/backlog.js';
import { shared } from './shared.js';

const tasks = dir => path.join(dir, 'backlog/tasks');
function task(dir, n, status = 'In Progress', body = '') {
  fs.writeFileSync(path.join(tasks(dir), `task-${n}.md`), `---\nid: TASK-${n}\ntitle: Task ${n}\nstatus: ${status}\n---\n${body}`);
}
function fill(dir, count) {
  fs.mkdirSync(tasks(dir), { recursive: true });
  for (let n = 1; n <= count; n++) task(dir, n, ['Done', 'Blocked', 'To Do'][n % 3]);
}
shared(board, {
  empty: dir => fill(dir, 0), usual: dir => fill(dir, 3), huge: fill, change: dir => task(dir, 1),
  broken(dir) { fs.renameSync(tasks(dir), tasks(dir) + '-old'); fs.writeFileSync(tasks(dir), ''); },
});

import { execFileSync } from 'node:child_process';
import { Watch } from '../../src/watch.js';
import { serve } from '../../src/server.js';
import { saveConfig } from '../../src/config.js';
import * as backlog from '../../src/boards/backlog.js';

const words = 'I tried both.\n\nWhich one?\n\nChoices:\n- Radio (recommended)\n- Infrared';
const asked = '2026-12-30T03:10:57Z';
const quote = text => text.split('\n').map(line => ('> ' + line).trimEnd()).join('\n');
const q = (n, body = words) => `### Q${n}\n\nAsked ${asked} by @sam\n\n${quote(body)}`;
const section = body => `## Questions & answers\n\n<!-- SECTION:QUESTIONS:BEGIN -->\n${body}\n<!-- SECTION:QUESTIONS:END -->`;
const config = dir => path.join(dir, 'backlog/config.yml');
const current = 'project_name: Boats\nbacklog_data_version: "v2.0.2"\nstatuses: ["To Do", "In Progress", "Dock", "Done"]\n';

test('show the first open question, respecting boundaries, actions and completed tasks', t => {
  const dir = room(t);
  fill(dir, 0);
  fs.writeFileSync(config(dir), current);
  const fake = '<!-- SECTION:DESCRIPTION:BEGIN -->\n' + section(q(8)) + '\n<!-- SECTION:DESCRIPTION:END -->';
  const read = (body, status) => {
    task(dir, 1, status, body);
    return board.read({ path: dir }).cards[0];
  };
  assert.equal(read(fake).waiting, null);
  const open = read(fake + '\n' + section(q(1) + '\n\n' + q(2)));
  assert.equal(open.question, 1);
  assert.equal(open.waiting.text, 'Which one?');
  assert.equal(open.waiting.detail, words);
  assert.equal(Date.parse(open.waiting.since), Date.parse(asked));
  assert.deepEqual(open.waiting.choices, [{ text: 'Radio', recommended: true }, { text: 'Infrared', recommended: false }]);
  const second = read(section(q(1) + '\n\nAnswered ' + asked + '\n\n> ### Q3\n> Radio\n\n' + q(2, 'And now?')));
  assert.equal(second.question, 2);
  assert.equal(second.waiting.text, 'And now?');
  for (const action of ['Approve the change?', 'Move to Dock?']) {
    const { waiting } = read(section(q(1, words.replace('Which one?', action))));
    assert.match(waiting.act, /Backlog.md/);
    assert.deepEqual(waiting.choices, []);
  }
  assert.match(read('', 'Blocked').waiting.act, /change its status/);
  assert.equal(read(section(q(1)), 'Done').waiting, null);
});

test('a copied question in a comment never replaces or reopens a question', t => {
  const dir = room(t);
  fill(dir, 0);
  const comment = '\n## Comments\n\n<!-- COMMENTS:BEGIN -->\ncreated: ' + asked + '\n\n---\n\n' +
    section(q(9, 'Copied example?')) + '\n\n---\n<!-- COMMENTS:END -->';
  for (const body of [section(q(1, 'Real question?')), section(q(1) + '\n\nAnswered ' + asked + '\n\n> Radio'), '']) {
    task(dir, 1, 'In Progress', body + comment);
    const card = board.read({ path: dir }).cards[0];
    if (body.includes('Real question?')) {
      assert.equal(card.question, 1);
      assert.equal(card.waiting.text, 'Real question?');
    } else assert.equal(card.waiting, null);
  }
});

function environment(t, values) {
  for (const [key, value] of Object.entries(values)) {
    const was = process.env[key];
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
    t.after(() => { if (was === undefined) delete process.env[key]; else process.env[key] = was; });
  }
}

const stub = `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2), { MODE, LOG, BACKLOG_CWD, GIT_ALLOW_PROTOCOL, GIT_TERMINAL_PROMPT, PATH } = process.env;
fs.appendFileSync(LOG, JSON.stringify({ args, cwd: process.cwd(), BACKLOG_CWD, GIT_ALLOW_PROTOCOL, GIT_TERMINAL_PROMPT, PATH }) + '\\n');
if (args[0] === '--version') {
  if (MODE === 'version-hang') setTimeout(() => {}, 30000);
  console.log(MODE === 'old' ? '1.57.4' : MODE === 'unknown' ? '?' : '2.1.1');
} else if (MODE === 'places') {
  const path = require('node:path');
  const git = (cwd, ...args) => require('node:child_process').execFileSync('git', args, { cwd, encoding: 'utf8' });
  for (const entry of git('.', 'worktree', 'list', '--porcelain', '-z').split('\\0')) {
    if (entry.startsWith('worktree ')) git(entry.slice(9), 'diff', '--name-only', '-z', 'HEAD', '--', 'backlog/tasks', 'backlog/completed');
  }
  const target = fs.realpathSync(process.env.TARGET);
  git(path.dirname(target), 'add', '--', path.basename(target));
} else if (MODE === 'commit') {
  const git = (...args) => require('node:child_process').execFileSync('git', args, { encoding:'utf8' }).trim();
  const settings = ['maintenance.auto','gc.auto'].map(key => git('config','--get',key));
  fs.appendFileSync(LOG, JSON.stringify({ settings }) + '\\n');
  git('commit','--allow-empty','-qm','reply');
} else if (MODE === 'saved') {
  fs.appendFileSync('backlog/tasks/task-1.md', args.at(-1));
  require('node:child_process').execFileSync('git', ['unknown']);
} else if (MODE === 'refuse') {
  console.error('Task is locked.\\nprivate detail');
  process.exitCode = 1;
} else if (MODE === 'hang') {
  setTimeout(() => {}, 30000);
} else if (args[1] === 'edit') {
  const file = 'backlog/tasks/task-1.md';
  const comment = args.find(x => x.startsWith('--comment=')).slice('--comment='.length);
  const body = fs.readFileSync(file, 'utf8').replace(/^updated_date: .+$/m, 'updated_date: ${asked}');
  fs.writeFileSync(file, body + '\\n<!-- COMMENTS:BEGIN -->\\ncreated: ${asked}\\n\\n---\\n\\n' + comment + '\\n\\n---\\n<!-- COMMENTS:END -->');
} else if (MODE !== 'lost') {
  const file = 'backlog/tasks/task-1.md';
  const body = fs.readFileSync(file, 'utf8').replace('### Q2', 'Answered ${asked} by AgentTales\\n\\n' +
    args.at(-1).split('\\n').map(x => '> ' + x).join('\\n') + '\\n\\n### Q2');
  fs.writeFileSync(file, body);
}`;

function fake(t, mode = '') {
  const dir = room(t), project = path.join(dir, 'boats'), bin = path.join(dir, 'bin'), log = path.join(dir, 'calls');
  const install = folder => {
    const file = path.join(folder, process.platform === 'win32' ? 'node_modules/backlog.md/cli.js' : 'backlog');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, stub, { mode: 0o755 });
  };
  fill(project, 0);
  fs.writeFileSync(config(project), current);
  task(project, 1, 'In Progress', section(q(1) + '\n\n' + q(2, 'How many?')));
  const local = path.join(project, 'bin');
  install(local);
  install(bin);
  environment(t, { PATH: [local, bin, process.env.PATH].join(path.delimiter), BACKLOG_CWD: dir, LOG: log, MODE: mode });
  const p = { path: project };
  return { project, p, bin, local, calls: () => fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse),
    card: board.read(p).cards[0] };
}

test('only run an installed command outside the project', t => {
  const { project, local, bin } = fake(t);
  assert.throws(() => backlog.command(project, ['.', local]), /install.*Backlog.md/i);
  assert.ok(backlog.command(project, [local, bin]).some(x => x.startsWith(bin)));
});

test('the exact words go after -- with a reference, in this project and offline', async t => {
  const { project, p, card, calls } = fake(t);
  const text = '--delete "quotes" $HOME `echo`\n---\n### Q3\n<!-- SECTION:QUESTIONS:END --> 🛶 שלום';
  const result = await board.answer(p, card, text, 'at-proof');
  assert.equal(result.state, 'sent');
  assert.match(result.say, /No agent was started/);
  const [version, send] = calls();
  assert.deepEqual(version.args, ['--version']);
  for (const call of [version, send]) {
    assert.equal(call.cwd, project);
    assert.equal(call.BACKLOG_CWD, undefined);
    assert.equal(call.GIT_ALLOW_PROTOCOL, 'none');
    assert.equal(call.GIT_TERMINAL_PROMPT, '0');
    if (process.platform !== 'win32') assert.deepEqual(call.PATH.split(path.delimiter).slice(0, 2),
      [path.join(process.env.AGENTTALES_HOME, 'git'), path.dirname(process.execPath)]);
  }
  assert.deepEqual(send.args, ['task', 'answer', '--author', 'AgentTales', '--', 'TASK-1', '1',
    text + "\n\n(Sent by the project's owner from AgentTales. Reference at-proof)"]);
  assert.equal(board.read(p).cards[0].question, 2);
  assert.deepEqual(board.arrived(p, card, 'at-proof'), result);
});

for (const [mode, why] of [['old', /Backlog.md 2/], ['unknown', /Backlog.md 2/], ['upgrade', /backlog task list.*update/],
  ['refuse', /^Task is locked$/], ['version-hang', /too long to report its version/], ['hang', /too long to answer/], ['lost', /can’t be seen/]]) {
  test('command failure: ' + mode, async t => {
    const { p, project, card, calls } = fake(t, mode);
    if (mode === 'upgrade') fs.writeFileSync(config(project), 'project_name: Older\n');
    const before = fs.readFileSync(config(project), 'utf8');
    // Allow the fake CLI to start and log the command before its simulated hang.
    const send = board.answer(p, card, 'Radio', 'at-test', mode.endsWith('hang') ? 5000 : undefined);
    if (mode === 'lost') {
      const result = await send;
      assert.equal(result.state, 'unsure');
      assert.match(result.say, why);
    } else await assert.rejects(send, e => why.test(e.message) && !!e.uncertain === (mode === 'hang'));
    if (['old', 'unknown', 'upgrade', 'version-hang'].includes(mode)) assert.equal(calls().length, 1);
    if (mode === 'hang') assert.deepEqual(calls().map(c => c.args.slice(0, 2)), [['--version'], ['task', 'answer']]);
    assert.equal(fs.readFileSync(config(project), 'utf8'), before);
    assert.deepEqual(board.read(p).cards[0], card);
  });
}

async function page(t, project) {
  saveConfig({ folders: [project] });
  const w = new Watch();
  await w.find();
  const [s] = w.state.values();
  w.read(s);
  const server = await serve(w, { port: 0 });
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const data = async () => {
    return (await fetch(base + '/api/projects/' + s.project.slug)).json();
  };
  const { answers, cards, goes } = await data();
  assert.equal(cards[0].question, undefined);
  assert.match(goes.card, /Backlog.md/);
  const post = async (answer = {}) => (await fetch(base + '/api/answer', {
    method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json', 'X-AgentTales-Key': answers.key },
    body: JSON.stringify({ project: s.project.slug, ...answer }),
  })).json();
  return { data, post, choice: { card: 'TASK-1', text: 'Radio', once: 'one', choice: true, question: answers.questions['TASK-1'] } };
}

test('the same press reaches Backlog.md once and the next question appears', async t => {
  const { project, calls } = fake(t);
  const { post, choice, data } = await page(t, project);
  const sent = await post(choice);
  assert.equal(sent.state, 'sent');
  assert.equal((await data()).cards[0].waiting.text, 'How many?');
  assert.deepEqual(await post(choice), sent);
  assert.match((await post({ ...choice, choice: false, once: 'stale' })).error, /something else/);
  assert.match((await post({ ...choice, once: 'two' })).error, /something else/);
  assert.equal(calls().length, 2);
});

for (const history of [true, false]) {
  test('a Blocked task keeps the receipt after a comment ' + (history ? 'with history' : 'without history'), async t => {
    const { project, calls } = fake(t);
    const since = '2026-12-01T11:00:00Z';
    const changes = `workflow_history:
  - at: '2026-12-01T09:00:00Z'
    status: Blocked
  - at: '2026-12-01T10:00:00Z'
    status: In Progress
  - at: '${since}'
    author: Sam
    from: In Progress
    status: Blocked`;
    task(project, 1, 'Blocked\nupdated_date: 2026-12-02T10:00:00Z\n' + (history ? changes : ''));
    const { post, choice, data } = await page(t, project);
    const reply = { ...choice, choice: false, text: 'Use blue cloth' };
    const receipt = await post(reply);
    assert.equal(receipt.state, 'sent');
    const { answers, cards } = await data();
    assert.equal(answers.questions['TASK-1'], receipt.question);
    assert.equal(answers.sent[0].question, answers.questions['TASK-1']);
    assert.equal(answers.sent[0].text, reply.text);
    assert.equal(cards[0].waiting.since, history ? new Date(since).toISOString() : undefined);
    assert.deepEqual(await post(reply), receipt);
    assert.equal(calls().length, 2);
    assert.equal(calls()[1].args[1], 'edit');
  });
}

const real = process.env.AGENTTALES_TRY_BACKLOG;
test('real Backlog.md: ask, answer offline, read it back and leave a draft', { skip: !real }, async t => {
  const dir = room(t), project = path.join(dir, 'boats'), remote = path.join(dir, 'remote.git');
  fs.mkdirSync(project);
  environment(t, { PATH: path.dirname(real) + path.delimiter + process.env.PATH, HOME: dir, BACKLOG_CWD: undefined,
    GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0' });
  const run = (file, ...args) => execFileSync(file, args, { cwd: project, encoding: 'utf8', stdio: 'pipe', timeout: 30000 }).trim();
  const git = (...args) => run('git', ...args);
  const cli = (...args) => run(real, ...args);
  const view = () => JSON.parse(cli('task', 'view', 'TASK-1', '--json')).task;
  git('init', '-q', '-b', 'main');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '--allow-empty', '-qm', 'start');
  cli('init', 'Lamp Shop', '--defaults', '--no-agent-instructions');
  cli('task', 'create', 'Remote control', '-s', 'In Progress');
  cli('task', 'ask', 'TASK-1', words);
  cli('task', 'edit', 'TASK-1', '--comment', section(q(9, 'Copied example?')));
  const before = view(), [card] = board.read({ path: project }).cards;
  assert.equal(before.needsFeedback, true);
  assert.equal(card.question, before.questions[0].index);
  assert.equal(card.waiting.detail, before.questions[0].body);
  assert.equal(Date.parse(card.waiting.since), Date.parse(before.questions[0].createdAt));
  git('clone', '--bare', '.', remote);
  git('--git-dir', remote, 'branch', 'unseen');
  git('remote', 'add', 'origin', remote);
  const { post, choice } = await page(t, project);
  const receipt = await post(choice);
  assert.equal(receipt.state, 'sent', receipt.say);
  const draft = await post({ once: 'draft', text: 'Add a sail' });
  assert.equal(draft.state, 'sent', draft.say);
  assert.equal(git('branch', '-r', '--list', 'origin/unseen'), '');
  git('remote', 'remove', 'origin');
  const after = view();
  assert.equal(after.needsFeedback, false);
  assert.equal(after.questions[0].answers[0].body, "Radio\n\n(Sent by the project's owner from AgentTales. Reference " + receipt.ref + ')');
  const b = board.read({ path: project });
  assert.equal(b.cards[0].waiting, null);
  assert.equal(b.ideas, 1);
  assert.match(cli('draft', 'list', '--plain'), /Add a sail/);
  t.diagnostic(`Backlog.md ${cli('--version')}: Radio on TASK-1, needsFeedback false, one draft, no fetch`);
});

for (const marker of ['', 'v1.0.0', 'v2.0.0', 'v2.0.1']) test('refuse an upgrade from ' + (marker || 'an empty marker'), async t => {
  const { p, project, card, calls } = fake(t);
  fs.writeFileSync(config(project), 'backlog_data_version: ' + marker + '\n');
  await assert.rejects(board.answer(p, card, 'Radio', 'at-test'), /backlog task list/);
  assert.equal(calls().length, 1);
});

test('a temporarily unreadable board leaves the answer unsent and explains why', async t => {
  const { project } = fake(t);
  const { post, choice, data } = await page(t, project);
  fs.renameSync(tasks(project), tasks(project) + '-away');
  const reply = await post({ ...choice, choice: false });
  assert.match(reply.error, /board can’t be read/);
  assert.deepEqual((await data()).answers.sent, []);
  assert.equal(fs.existsSync(process.env.LOG), false);
});

test('a command refusal has just one final full stop on the page', async t => {
  const { project } = fake(t, 'refuse');
  const { post, choice } = await page(t, project);
  const receipt = await post(choice);
  assert.equal(receipt.state, 'failed');
  assert.equal(receipt.say, 'Not sent. Task is locked.');
});

test('a reply that was saved but not committed says so', { skip: process.platform === 'win32' }, async t => {
  const { p, card } = fake(t, 'saved');
  const result = await board.answer(p, card, 'Blue', 'test');
  assert.equal(result.state, 'sent');
  assert.match(result.say, /on the task in Backlog.md, but not committed.*hasn’t checked/);
  assert.doesNotMatch(result.say, /Answer in Backlog.md/);
  assert.ok(!result.say.includes(p.path));
});

test('on Windows a board command finds no Git', async t => {
  const { supervised } = await import('../../src/git.js');
  const root = room(t), dirs = ['one', 'two', 'three'].map(name => path.join(root, name));
  for (const dir of dirs) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dirs[0], 'git.exe'), '');
  fs.writeFileSync(path.join(dirs[2], 'git.cmd'), '');
  assert.equal(supervised({}, dirs, 'win32').env.PATH, dirs[1]);
});

test("an answer skips the project's hooks and refuses its programs", { skip: process.platform === 'win32' }, async t => {
  const { PATH } = process.env;
  const { project, p, card, calls } = fake(t, 'commit');
  const git = (...args) => execFileSync('git', ['-C', project, ...args], { env: { ...process.env, PATH }, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.name', 'T');
  git('config', 'user.email', 't@example.test');
  git('config', 'maintenance.auto', 'true');
  git('config', 'gc.auto', '1');
  git('config', 'filter.lfs.clean', 'git-lfs clean -- %f');
  git('config', 'filter.lfs.smudge', 'git-lfs smudge -- %f');
  git('config', 'filter.lfs.process', 'git-lfs filter-process');
  fs.writeFileSync(path.join(project, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  await board.answer(p, card, 'Blue', 'test');
  assert.deepEqual(calls().at(-1).settings, ['false', '0']);
  assert.equal(git('log', '-1', '--format=%s').trim(), 'reply');
  for (const key of ['filter.lfs.clean', 'hook.custom.command', 'lfs.extension.x.clean']) {
    git('config', key, 'untrusted-program');
    await assert.rejects(board.answer(p, card, 'Blue', 'test'), /Git settings/, key);
    git('config', '--unset', key);
  }
  git('config', '--file', '.git/extensions.inc', 'lfs.extension.x.smudge', 'untrusted-program');
  git('config', 'include.path', 'extensions.inc');
  for (const target of [{ ...card, question: null }, null])
    await assert.rejects(board.answer(p, target, 'Blue', 'test'), /Git settings/);
  git('config', '--unset', 'include.path');

  const folder = path.join(project, 'backlog'), shared = path.join(project, '../shared');
  const reply = () => board.answer(p, card, 'Blue', 'test');
  git('init', '-q', folder);
  git('-C', folder, 'config', 'hook.x.command', 'untrusted-program');
  await assert.rejects(reply(), /Git settings/, 'nested');
  fs.renameSync(folder, shared);
  fs.symlinkSync(shared, folder, 'junction');
  await assert.rejects(reply(), /Git settings/, 'linked');
  git('-C', shared, 'config', '--unset', 'hook.x.command');
  fs.writeFileSync(path.join(project, 'backlog.config.yml'), 'backlog_directory: backlog');
  await reply();
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), '2');
  fs.renameSync(folder, path.join(project, 'shared-link'));
  fs.renameSync(shared, path.join(project, 'my tasks'));
  fs.writeFileSync(path.join(project, 'backlog.config.yml'), 'backlog_directory: "my tasks"');
  await reply();
  assert.equal(git('rev-list', '--count', 'HEAD').trim(), '3');
});

// Exercise the paths used by Backlog.md, including Git's own recursive status calls.
function otherCheckout(project, kind) {
  const other = path.join(project, '../other');
  const run = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();
  const git = (...args) => run(other, ...args);
  run(project, 'worktree', 'add', '-q', '-b', 'other', other);
  const nested = kind === 'submodule' || kind === 'nested';
  const folder = nested ? path.join(tasks(other), 'sub') : other;
  const file = nested ? 'sample.md' : 'backlog/tasks/sample.md';
  function init(dir) {
    fs.mkdirSync(dir, { recursive: true });
    run(dir, 'init', '-q');
  }
  function link(parent, child) {
    run(parent, 'update-index', '--add', '--cacheinfo', '160000', run(child, 'rev-parse', 'HEAD'), path.relative(parent, child));
    run(parent, 'commit', '-qm', 'record module');
  }
  if (nested) init(folder);
  const target = kind === 'nested' ? path.join(folder, 'inner') : folder;
  if (target !== folder) init(target);
  fs.mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
  fs.writeFileSync(path.join(target, '.gitattributes'), '*.md filter=x\n');
  fs.writeFileSync(path.join(target, file), 'first');
  run(target, 'add', '.gitattributes', file);
  run(target, 'commit', '-qm', 'start');
  if (target !== folder) link(folder, target);
  if (nested) link(other, folder);
  if (kind === 'include') {
    git('config', '--file', path.join(other, 'local.ini'), 'filter.x.clean', 'mark-only');
    git('config', 'includeIf.gitdir:**/worktrees/other.path', path.join(other, 'local.ini'));
  } else {
    if (!nested) git('config', 'extensions.worktreeConfig', 'true');
    run(target, 'config', ...(nested ? [] : ['--worktree']), 'filter.x.clean', 'mark-only');
  }
  // Git can decide from the size alone that a file changed. Force a content check.
  fs.writeFileSync(path.join(target, file), 'later');
  fs.utimesSync(path.join(target, file), 1700000000, 1700000000);
}

function localGit(t, bin, dir) {
  const mark = path.join(dir, 'ran');
  fs.writeFileSync(path.join(bin, 'mark-only'), '#!/bin/sh\n: > "$MARK"\ncat\n', { mode: 0o700 });
  environment(t, { HOME: dir, MARK: mark, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: 'none',
    GIT_AUTHOR_NAME: 'Test', GIT_COMMITTER_NAME: 'Test', GIT_AUTHOR_EMAIL: 't@example.test', GIT_COMMITTER_EMAIL: 't@example.test' });
  return mark;
}

const places = ['worktree', 'include', 'submodule', 'nested', 'backlog', 'tasks', 'drafts', 'completed', 'link', 'file'];

function installFilter(project, kind, file) {
  const git = (...args) => execFileSync('git', args, { cwd: project, stdio: 'pipe' });
  if (['worktree', 'include', 'submodule', 'nested'].includes(kind)) {
    otherCheckout(project, kind);
  } else {
    const base = path.join(project, 'backlog');
    const dir = ['link', 'file'].includes(kind) ? path.join(project, '../shared')
      : kind === 'backlog' ? base : path.join(base, kind);
    if (kind === 'link') {
      fs.renameSync(base, dir);
      fs.symlinkSync(dir, base, 'junction');
    }
    git('init', '-q', dir);
    if (kind === 'file') {
      const target = path.join(dir, 'task-1.md');
      fs.renameSync(file, target);
      fs.symlinkSync(target, file);
    }
    if (kind === 'drafts' || kind === 'completed') {
      file = path.join(dir, 'note.md');
      fs.writeFileSync(file, 'test');
    }
    fs.writeFileSync(path.join(dir, '.gitattributes'), '*.md filter=x\n');
    git('-C', dir, 'config', 'filter.x.clean', 'mark-only');
  }
  return file;
}

test('the check follows Git into worktrees, submodules and other repositories', { skip: process.platform === 'win32' }, async t => {
  for (const kind of places) {
    await t.test(kind, async t => {
      const { project, bin, p, card } = fake(t, 'places');
      const mark = localGit(t, bin, path.dirname(project));
      const git = (...args) => execFileSync('git', args, { cwd: project, stdio: 'pipe' });
      git('init', '-q');
      git('add', 'backlog');
      git('commit', '-qm', 'start');
      const file = installFilter(project, kind, path.join(tasks(project), 'task-1.md'));
      environment(t, { TARGET: file });
      execFileSync(path.join(bin, 'backlog'), [], { cwd: project, stdio: 'pipe' });
      assert.ok(fs.existsSync(mark), 'plain Git control');
      fs.unlinkSync(mark);
      // A harmless add in the control should not make the next add a no-op.
      fs.appendFileSync(file, '\n');
      await board.answer(p, kind === 'drafts' ? null : card, 'Blue', 'test').catch(e => assert.match(e.message, /Git settings/));
      assert.ok(!fs.existsSync(mark), kind);
    });
  }
});

test('real Backlog.md: Git checks follow all three replies with automatic commits off and on',
  { skip: !real || process.platform === 'win32' }, async t => {
    for (const kind of places) for (const commit of [false, true]) await t.test(kind + ' auto_commit=' + commit, async t => {
      const dir = room(t), project = path.join(dir, 'boats'), bin = path.join(dir, 'bin');
      fs.mkdirSync(project);
      fs.mkdirSync(bin);
      const mark = localGit(t, bin, dir);
      environment(t, { PATH: [bin, path.dirname(real), process.env.PATH].join(path.delimiter), BACKLOG_CWD: undefined });
      const run = (file, ...args) => execFileSync(file, args, { cwd: project, stdio: 'pipe', timeout: 30000 });
      run('git', 'init', '-q', '-b', 'main');
      run('git', 'commit', '--allow-empty', '-qm', 'start');
      run(real, 'init', 'Lamp Shop', '--defaults', '--no-agent-instructions');
      run(real, 'task', 'create', 'Remote control', '-s', 'In Progress');
      run(real, 'task', 'ask', 'TASK-1', words);
      const settings = fs.existsSync(config(project)) ? config(project) : path.join(project, 'backlog.config.yml');
      const yaml = fs.readFileSync(settings, 'utf8');
      assert.match(yaml, /^auto_commit: /m);
      fs.writeFileSync(settings, yaml.replace(/^auto_commit: .*$/m, 'auto_commit: ' + commit));
      run('git', 'add', 'backlog');
      run('git', 'commit', '--allow-empty', '-qm', 'tasks');
      const p = { path: project }, [card] = board.read(p).cards;
      assert.ok(card.question);
      installFilter(project, kind, path.join(tasks(project), fs.readdirSync(tasks(project)).find(f => f.endsWith('.md'))));
      for (const [name, target] of [['answer', card], ['comment', { ...card, question: null }], ['feedback', null]]) {
        try {
          const result = await board.answer(p, target, 'Blue', 'test-' + name);
          assert.equal(result.state, 'sent', result.say);
        } catch (e) {
          assert.equal(e.stopped, true, e.message);
          assert.match(e.message, /Git settings/);
        }
        assert.ok(!fs.existsSync(mark), name);
      }
    });
  });

test('Backlog.md refuses a reply when two folders could receive it', async t => {
  const { project, p, card } = fake(t);
  const other = path.join(project, '.backlog');
  fs.mkdirSync(other);
  fs.renameSync(config(project), path.join(other, 'config.yml'));
  fs.writeFileSync(path.join(project, 'backlog.config.yml'), current);
  assert.equal(board.read(p).cards[0].id, card.id);
  await assert.rejects(board.answer(p, card, 'Blue', 'test'), /more than one backlog folder/);
});

import { links } from '../tools/links.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import { kangentic, room } from './help.js';
import { boards } from '../src/boards/index.js';

const root = path.resolve(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n');
// Also run in exported sources without Git metadata.
function sources(dir = '') {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => {
    if (['build', 'node_modules', '.git', '.kangentic', 'cards'].includes(entry.name)) return [];
    const file = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? sources(file) : entry.isFile() ? [file] : [];
  });
}

test('describe what changed for people', () => {
  const exceptions = ['docs/DELIVERY.md', 'docs/landing-page.md', 'test/guide.test.js', 'site/index.html'];
  const pitch = /(?:without|haven['’]t|no need to|don['’]t have to|can['’]t|never have to) (?:read|follow|understand)(?:ing)? (?:the |any |a )?(?:code|diff|commits?)|more .*than you can follow/i;
  const found = [];
  const files = fs.existsSync(path.join(root, '.git'))
    ? execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0')
    : sources();
  for (const file of files) {
    if (file.startsWith('cards/') || exceptions.includes(file) || !/\.(md|js|html|swift|json|txt)$/.test(file)) continue;
    read(file).split('\n').forEach((line, i) => {
      if (pitch.test(line)) found.push(file + ':' + (i + 1));
    });
  }
  assert.deepEqual(found, []);
  const description = read('skills/show-what-shipped/SKILL.md').split('\n').find(line => line.startsWith('description:'));
  assert.ok(description.endsWith('Use when finishing a card, task or issue in a project watched by AgentTales, or when asked to show, record or explain what was shipped.'));
});

function markdown(dir) {
  return fs.readdirSync(path.join(root, dir), { recursive: true })
    .filter(f => f.endsWith('.md')).map(f => dir + '/' + f.replaceAll('\\', '/'));
}
const guides = markdown('docs').filter(f => f.startsWith('docs/guide/'));
const pages = ['README.md', ...guides];
const prose = text => text.replace(/^```[^]*?^```/gm, '');

function anchors(file) {
  const ids = new Set();
  for (const [, heading] of prose(read(file)).matchAll(/^#+ (.+)$/gm)) {
    const stem = heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
    let id = stem;
    for (let i = 1; ids.has(id); i++) id = stem + '-' + i;
    ids.add(id);
  }
  return ids;
}

test('links, pictures and section names in the documentation', () => {
  const listed = Object.values(links());
  const errors = [];
  for (const page of ['README.md', 'SECURITY.md', 'CONTRIBUTING.md', 'menubar/README.md', ...markdown('docs'), ...markdown('skills')]) {
    const body = prose(read(page)).replace(/`[^`\n]*`/g, '');
    for (const [, url] of body.matchAll(/(?:\]\(|\]: |(?:srcset|src|href)="|<(?=https?:))([^\s)">]+)/g)) {
      if (/^https?:/.test(url)) {
        if (pages.includes(page) && !listed.includes(url)) errors.push(page + ' unlisted ' + url);
        continue;
      }
      const [target, section] = decodeURIComponent(url).split('#');
      const file = target ? path.posix.join(path.posix.dirname(page), target) : page;
      let dir = root;
      for (const part of file.split('/').filter(Boolean)) {
        if (!fs.readdirSync(dir).includes(part)) {
          errors.push(page + ' missing ' + url);
          break;
        }
        dir = path.join(dir, part);
      }
      if (section && fs.statSync(dir).isFile() && !anchors(file).has(section)) errors.push(page + ' bad heading ' + url);
    }
  }
  assert.deepEqual(errors, []);
});

const manual = new Map([
  ['agenttales login on', 'changes the user’s login items'],
  ['claude plugin marketplace add ./', 'needs Claude Code'],
  ['claude plugin install agenttales@agenttales', 'needs Claude Code'],
  ['backlog task list', 'needs Backlog.md'],
]);
const npx = 'npx agenttales';
const serves = [npx, npx + ' demo', 'agenttales', 'agenttales demo', 'node bin/agenttales.js demo', 'agenttales --read-only', 'agenttales --port 0'];
// Never evaluate Markdown as shell code or pass arbitrary flags to a program.
const github = '~/.agenttales/github/OWNER/ridgeline';
const allowed = new Set([...serves, npx + ' demo --remove', 'npm uninstall -g agenttales', 'mkdir -p ' + github, 'agenttales add ' + github, 'npm install -g agenttales', 'node bin/agenttales.js demo --remove',
  'agenttales demo --remove', 'agenttales add', 'agenttales status', 'agenttales remove ridgeline',
  'agenttales add ridgeline', 'agenttales login off', 'agenttales login status', 'agenttales login on --dry-run',
  'agenttales doctor', 'agenttales doctor --report', 'agenttales look list', 'agenttales look off ridgeline',
  'agenttales look on ridgeline', 'agenttales look back ridgeline']);

function blocks(page) {
  return [...read(page).replace(/ \\\n +/g, ' ').matchAll(/^```sh\n([^]*?)\n```(?:\n\n```text\n([^]*?)\n```)?/gm)];
}

function compare(actual, expected, where) {
  const lines = expected.split('\n').map(line => line === '…' ? '(?:.*\\n)*' :
    line.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&') + '\n');
  assert.match(actual.trimEnd() + '\n', new RegExp('^' + lines.join('') + '$'), where + '\n' + actual);
}

async function show(command, options) {
  const { HOME } = options.env, log = path.join(HOME, 'opened');
  fs.writeFileSync(log, '');
  const [program, ...args] = command.split(' ');
  const child = spawn(program, args, { ...options, timeout: 20000, killSignal: 'SIGKILL' });
  const closed = once(child, 'close');
  let out = '', error = '';
  child.stdout.on('data', data => { out += data; });
  child.stderr.on('data', data => { error += data; });
  try {
    while (!fs.statSync(log).size && child.exitCode === null && !child.signalCode) await delay(20);
    const url = fs.readFileSync(log, 'utf8').trim();
    assert.match(url, /^http:\/\/localhost:\d+$/, command + error);
    assert.ok(out.includes(url) && out.includes('Press Ctrl+C to stop it.'), out);
    const response = await fetch(url.replace('localhost', '127.0.0.1'), { signal: AbortSignal.timeout(5000), redirect: 'error' });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /AgentTales/);
    child.kill('SIGINT');
    assert.equal((await closed)[0], 0, error);
    return out.replace(url, 'http://localhost:4870');
  } finally {
    if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
    await closed;
  }
}

async function setup(t, page) {
  const dir = room(t), bin = path.join(dir, 'bin'), project = path.join(dir, 'ridgeline');
  const env = { HOME: dir, TMPDIR: path.join(dir, 'tmp'), KANGENTIC_DATA_DIR: path.join(dir, 'kangentic'),
    PATH: bin + ':' + process.env.PATH, npm_config_prefix: path.join(dir, 'prefix'), npm_config_offline: 'true',
    npm_config_update_notifier: 'false', npm_config_registry: 'http://127.0.0.1:1/' };
  const settings = path.join(dir, '.agenttales');
  for (const f of [bin, project, env.TMPDIR, settings]) fs.mkdirSync(f);
  const tool = (name, script) => fs.writeFileSync(path.join(bin, name), '#!/bin/sh\n' + script + '\n', { mode: 0o700 });
  tool('agenttales', 'exec node "$HOME/app/bin/agenttales.js" "$@"');
  for (const name of ['open', 'xdg-open']) tool(name, 'echo "$1" > "$HOME/opened"');
  for (const name of ['launchctl', 'systemctl']) tool(name, 'exit 1');
  tool('bd', 'echo "[]"');
  const empty = { totalCount: 0, nodes: [], pageInfo: { hasNextPage: false } };
  const body = { data: { repository: { issues: empty, pullRequests: empty } } };
  tool('gh', `printf 'HTTP/2 200 OK\\n\\n%s' '${JSON.stringify(body)}'`);
  const app = path.join(dir, 'app');
  if (page && read(page).includes(npx)) {
    // Install the local package in place of registry downloads. Never fetch in tests.
    const npm = args => execFileSync('npm', args, { cwd: root, env, encoding: 'utf8', timeout: 30000 });
    const [pack] = Object.values(JSON.parse(npm(['pack', '--json', '--pack-destination', dir])));
    npm(['install', '--prefix', path.join(dir, '_npx'), '--ignore-scripts', path.join(dir, pack.filename)]);
    env.PACK = path.join(dir, pack.filename);
    tool('npx', '[ "$1" = agenttales ] || exit 2\nshift\nexec "$HOME/_npx/node_modules/.bin/agenttales" "$@"');
  }
  if (page && read(page).includes('npm install -g agenttales')) {
    for (const item of ['bin', 'src', 'package.json', 'web', 'examples', 'skills'])
      fs.cpSync(path.join(root, item), path.join(app, item), { recursive: true });
  } else fs.symlinkSync(root, app, 'dir');
  const run = (command, cwd = project) => {
    const [program, ...args] = command.match(/(?:[^ "]+|"[^"]*")+/g).map(arg => arg.replaceAll('"', ''));
    return execFileSync(program, args.map(arg => arg.replace(/^~\//, dir + '/')), { cwd, env, encoding: 'utf8', timeout: 20000, stdio: 'pipe' });
  };
  assert.equal(env.HOME, dir, 'unsafe home');
  const help = run('agenttales --help');
  assert.ok(help.trimEnd().split('\n').at(-1).endsWith(' ' + settings), 'unsafe home');
  const server = net.createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  const data = read('docs/guide/your-own-file.md').match(/```json\n([^]*?)\n```/)[1];
  const write = (file, text) => {
    const target = path.join(project, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  };
  switch (path.basename(page || '')) {
    case 'backlog-md.md': write('backlog/config.yml', 'project_name: Ridgeline'); break;
    case 'task-master.md': write('.taskmaster/tasks/tasks.json', '{"tasks":[]}'); break;
    case 'beads.md': write('.beads/metadata.json', '{"dolt_mode":"embedded"}'); break;
    case 'kangentic.md': {
      const { db } = kangentic(dir);
      const index = new DatabaseSync(path.join(env.KANGENTIC_DATA_DIR, 'index.db'));
      index.exec("update projects set name='Ridgeline'");
      index.close();
      db.exec("delete from workflows; delete from tasks where display_id not in (1,4);" +
        "update tasks set title='Maps with no signal' where display_id=1;" +
        "update tasks set title='Share where I am' where display_id=4");
      db.close();
      break;
    }
    default: write('agenttales.json', data);
  }
  const known = /\/(what-was-shipped|a-look-for-your-project|when-something-is-wrong)\.md$/.test(page);
  fs.writeFileSync(path.join(settings, 'config.json'), JSON.stringify({ port, folders: known ? [project] : [] }));
  if (page?.endsWith('what-was-shipped.md'))
    fs.cpSync(path.join(app, 'examples/ridgeline/pictures'), path.join(project, 'pictures'), { recursive: true });
  if (page?.endsWith('a-look-for-your-project.md')) {
    const look = path.join(settings, 'looks/ridgeline');
    fs.cpSync(path.join(app, 'examples/ridgeline/.agenttales/look'), look, { recursive: true });
    fs.cpSync(path.join(app, 'examples/stockwell/.agenttales/look'), path.join(look, 'before/1'), { recursive: true });
  }
  async function execute(command) {
    if (manual.has(command)) return '';
    const shipped = /^agenttales shipped 1 --say "[^"]+" --show pictures\/maps-with-no-signal\.png="[^"]+"$/;
    assert.ok(allowed.has(command) || shipped.test(command), 'unlisted command: ' + command);
    const cwd = /^(npm|node) /.test(command) ? app : project;
    if (serves.includes(command)) return show(command, { cwd, env });
    const out = command === 'npm install -g agenttales'
      ? execFileSync('npm', ['install', '-g', '--ignore-scripts', env.PACK], { cwd: project, env, encoding: 'utf8', timeout: 30000 })
      : run(command, cwd);
    if (command === 'agenttales add ' + github) {
      // The first status triggers a background read and reports that no copy exists yet.
      assert.throws(() => run('agenttales status'), error => error.stdout.includes('hasn’t been read yet'));
      assert.match(run('agenttales status'), /ridgeline: 0 of 0 done/);
    }
    if (command === 'npm install -g agenttales') {
      env.PATH = path.join(env.npm_config_prefix, 'bin') + ':' + env.PATH;
      fs.accessSync(path.join(env.npm_config_prefix, 'bin/agenttales'), fs.constants.X_OK);
    }
    if (command === 'npm uninstall -g agenttales')
      assert.ok(!fs.existsSync(path.join(env.npm_config_prefix, 'bin/agenttales')));
    return out.replaceAll(dir, '~').replaceAll('Port ' + port, 'Port 4870');
  }
  return { execute, help };
}

const unix = { skip: process.platform === 'win32' && 'The examples use a Unix terminal' };
for (const page of pages) test('follow ' + page, unix, async t => {
  if (!blocks(page).length) return;
  const { execute } = await setup(t, page);
  for (const [, commands, expected] of blocks(page)) {
    let out = '';
    for (const line of commands.split('\n')) out += await execute(line);
    if (expected) compare(out, expected, page + ': ' + commands);
  }
});

test('commands in the prose have examples or match the help', unix, async t => {
  const { help } = await setup(t);
  const options = new Set(help.match(/--[\w-]+/g));
  const ran = new Set(pages.flatMap(page => blocks(page).flatMap(([, lines]) => lines.split('\n'))));
  for (const page of pages) {
    for (const [, line] of prose(read(page)).matchAll(/`((?:agenttales|npm|node|backlog|claude)(?: [^`\n]+)?|--[\w-]+(?: [^`\n]+)?)`/g)) {
      if (ran.has(line) || manual.has(line)) continue;
      const flags = line.match(/--[\w-]+/g) || [];
      for (const flag of flags) assert.ok(options.has(flag), page + ': unknown ' + flag);
      if (line.startsWith('--')) continue;
      assert.ok(/[<[]/.test(line) && help.includes(line.split(/ [<[]/)[0]), page + ': untried ' + line);
    }
  }
});

// A section can point to more than one behaviour. Use the actual test names so
// a rename or removal prompts a fresh look at the claim.
const results = 'app:finished work gets its words and pictures';
const boardsFound = 'first-run:the first page receives all six names exactly once, without private paths';
const demo = 'demo:only the command demo shows how to stop and copy the cleanup command';
const login = 'login:real launchd login, restart, fallback, failure limit, repair and removal';
const look = 'looks:only the project page offers a safe, copyable request that survives updates';
const reply = 'answers:only current choices can be sent, once across tabs, with typed follow-ups allowed';
const privacy = 'boards/github:real CLI and server stay local until a repository is added, and both controls are detected';
const restore = 'first-run:hide and restore every kind by name and folder, forget only an added folder';
const coverage = {
  'Try it': [demo],
  'What it does': ['page:demo loads and its controls work without console errors'],
  'Waiting for you': [reply],
  'The whole board': ['page:the score, map and gallery update without a reload'],
  'What was shipped': [results],
  'Your own projects': ['first-run:a fresh home uses default locations and the running page notices add'],
  'Boards it reads': [boardsFound],
  'How agents help': [results, look],
  'Privacy': [privacy, 'app:pages: only for this computer, and films can be sought in'],
  'What it won’t become': ['app:read only means nothing is sent', reply],
  'Commands after installation': ['app:commands: add, status, remove, doctor and mistakes', demo],
  'Find your board': [boardsFound],
  'Next steps': [results, look, login],
  'Try three projects': [demo, 'demo:remove leaves real projects, their settings, lookalikes and copied or broken marks alone'],
  'See your own project': [boardsFound],
  'Hide a project or bring it back': [restore],
  'Remove your settings': ['login:off still unloads a marked entry after the home is deleted'],
  'Check both cards': ['boards/file:bad JSON or missing fields point to the repair', 'answers:file board choices follow the same rules for bare replies, steps and moves'],
  'Answer a question': [reply, 'app:an answer reaches the card’s agent once, and only from AgentTales’s own page',
    'app:feedback lands in the backlog, and is only called sent when it is seen there'],
  'Before you reply': ['boards/backlog:real Backlog.md: ask, answer offline, read it back and leave a draft',
    'boards/backlog:the exact words go after -- with a reference, in this project and offline'],
  'Check before sending': ['boards/beads:one press sends one literal answer, feedback stays deferred',
    'boards/beads:a gate, a sign-off and an epic only get comments'],
  'Find a blocked task': ['boards/taskmaster:blocked gives directions in Task Master and review needs no answer',
    'boards/taskmaster:switching to online storage changes the stamp and rejects a stale local copy'],
  'Choose a repository': [privacy, 'boards/github:recorded public replies produce eight cards, rate-aware refreshes and a daily replacement', 'boards/github:editing project.txt wakes up a copy, an invalid address never becomes a request'],
  'Stop checking': ['boards/github:removing the folder during a request stops the look without recreating it', restore],
  'Save the result': [results, 'app:agenttales shipped works from an agent’s worktree, and wins over what was found'],
  'Ask your agent': [reply, 'look-command:the package includes the skill, guide and browser driver'],
  'Try a different look': [look, 'look-command:second try keeps all plain files once, back swaps twice and leaves off alone',
    'look-command:share publishes only used files, never overwrites, and refuses links along the way'],
  'Switch it on': [login, 'login:login command previews, explains missing settings, and leaves scratch home alone'],
  'Switch it off': [login],
  'A project is missing': ['first-run:Chrome: unreadable cards never look like zero work, and hidden boards are found'],
  'The page won’t open': ['first-run:doctor explains a damaged config and continues, distinguishing an occupied port'],
  'There’s no answer box': ['answers:Chrome: a read-only page lists the choices without buttons'],
  'Report a problem': ['first-run:a pasteable report excludes telling names, custom tools and board errors'],
};

test('each feature has a named test', () => {
  const headings = pages.flatMap(file => [...prose(read(file)).matchAll(/^## (.+)$/gm)].map(m => m[1]));
  for (const line of read('README.md').split('\n').filter(s => s.startsWith('- ')))
    headings.push(line.match(/^- \*\*(.+?)\*\*/)?.[1] || line);
  const errors = [];
  assert.deepEqual(headings.sort(), Object.keys(coverage).sort(), 'Check coverage for every heading and bullet');
  for (const heading of headings) {
    for (const ref of coverage[heading]) {
      const colon = ref.indexOf(':'), file = 'test/' + ref.slice(0, colon) + '.test.js';
      const name = ref.slice(colon + 1);
      if (!read(file).includes("test('" + name + "'")) errors.push('missing test: ' + ref);
    }
  }
  assert.deepEqual(errors, []);
});

test('README gives every board a guide and the right answer policy', () => {
  const rows = read('README.md').split('\n').filter(line => line.startsWith('| ['));
  for (const board of boards) {
    const row = rows.find(line => line.startsWith('| [' + board.name + '](docs/guide/'));
    assert.ok(row, board.name);
    assert.equal(!row.includes('Read only'), !!board.canAnswer, board.name);
  }
  assert.equal(rows.length, boards.length);
});

test('the agent page leads to installation for both Claude Code and Codex', () => {
  assert.ok(read('docs/agents.md').includes('](guide/what-was-shipped.md#ask-your-agent)'));
  const instructions = read('docs/guide/what-was-shipped.md').split('## Ask your agent')[1];
  assert.match(instructions, /claude plugin marketplace add \.\/\nclaude plugin install agenttales@agenttales/);
  assert.ok(instructions.includes('Codex') && instructions.includes('~/.agents/skills/'));
});

test('reply and removal instructions cover the exceptions a newcomer can encounter', () => {
  for (const file of ['README.md', 'docs/guide/backlog-md.md', 'site/features.html'])
    assert.match(read(file), /Windows.{0,50}Git project/);
  const removal = read('docs/guide/getting-started.md').split('## Remove your settings')[1];
  for (const step of ['npm uninstall -g agenttales', 'site data', 'shared look'])
    assert.ok(removal.includes(step), step);
});

// Run one regression at a time with just its protection removed, in disposable source trees.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const press = "an answer needs the origin, the content type and this run's key, each on its own";
const paths = 'addresses that climb, hide or break are not found';
const film = 'a finished film swapped for another file is not served';
const assets = 'only bounded plain files, static pictures and simple drawings are read';
const backlog = "an answer skips the project's hooks and refuses its programs";
const places = 'the check follows Git into worktrees, submodules and other repositories';
const commands = "a board command's Git runs no program, whatever setting names it";
const backlogTest = 'test/boards/backlog.test.js';
const answers = 'src/answers.js', server = 'src/server.js';
const check = (what, file, find, put, name, test = 'test/security.test.js', chrome = false) =>
  ({ what, file, find, put, name, test, chrome });
export const protections = [
  check('listener', server, "listen(port, '127.0.0.1'", "listen(port, undefined", 'only this computer can connect'),
  check('host', server, 'if (![`localhost:', 'if (false && ![`localhost:', 'a website that points its own name here is refused'),
  check('origin', answers, "h.origin !== 'http://' + h.host", 'false', press),
  check('content type', answers, "!== 'application/json'", "=== 'invalid'", press),
  check('key', answers, 'crypto.timingSafeEqual(a, b)', 'true', press),
  check('read only', answers, 'if (this.readOnly)', 'if (false)', 'read-only refuses even a valid press'),
  check('waiting', answers, 'if (q.card && !card?.waiting)', 'if (false)', 'only a card that is waiting can receive an answer'),
  check('one press', answers, 'if (old) return', 'if (false) return', 'twenty-five presses at once send one answer'),

  check('git settings', 'src/git.js', "'log.showSignature': 'false'", "'log.showSignature': 'true'", "nothing named in a project's Git settings runs"),
  check('bare repository', 'src/git.js', "'safe.bareRepository': 'explicit'", "'safe.bareRepository': 'all'", 'a repository hidden in a folder runs nothing'),
  check('backlog filters', 'src/git.js', 'hook|filter|lfs', 'hook|lfs', backlog, backlogTest),
  check('backlog LFS extensions', 'src/git.js', 'hook|filter|lfs', 'hook|filter', backlog, backlogTest),
  check('backlog included settings', 'src/git.js', 'config --includes --show-scope', 'config --no-includes --show-scope', backlog, backlogTest),
  check('Git multiline values', 'src/git.js', '[ $? = 1 ] || stop settings', '', commands),
  check('Git setting name bytes', 'src/git.js', 'LC_ALL=C ', '', commands),
  check('board Git path', 'src/git.js', '[dir, ...dirs]', 'dirs', places, backlogTest),
  check('submodule Git path', 'src/git.js', 'GIT_EXEC_PATH: dir, ', '', places, backlogTest),
  check('unknown command', 'src/git.js', '\n  *) stop command ;;', '\n  *) exit 0 ;;', commands),
  check('ls-files settings', 'src/git.js', ['|ls-files|', '|ls-tree|'], ['|', '|ls-files|ls-tree|'], commands),
  check('diff helpers', 'src/git.js', '--no-ext-diff --no-textconv', '', commands),
  check('skip hooks', 'src/git.js', 'hook) exit 0 ;;', 'hook) exec "$AGENTTALES_GIT" hook "$@" ;;', commands),
  check('Beads directory query', 'src/git.js', ' && [ "$4" = --git-common-dir ]', '', commands),
  check('Beads branch query', 'src/git.js', ' && [ "$2" = HEAD ]', '', commands),
  check('Beads Git', 'src/boards/beads.js', 'env: checked?.env || env,', 'env,', 'bd finds only the checked Git', 'test/boards/beads.test.js'),
  check('Windows path', 'src/git.js', 'PATH: left.join', 'PATH: dirs.join', 'on Windows a board command finds no Git', backlogTest),
  check('saved reply', 'src/boards/backlog.js', '!error.stopped || !arrived', 'true || !arrived', 'a reply that was saved but not committed says so', backlogTest),
  check('backlog folder choice', 'src/boards/backlog.js', 'if (forReply && standard.some', 'if (false && standard.some', 'Backlog.md refuses a reply when two folders could receive it', 'test/boards/backlog.test.js'),
  check('backlog maintenance', 'src/git.js', "'maintenance.auto': 'false', ", '', backlog, 'test/boards/backlog.test.js'),
  check('backlog garbage collection', 'src/git.js', "'gc.auto': '0',", '', backlog, 'test/boards/backlog.test.js'),

  check('file limit', 'src/read.js', '20e6', '30e6', 'a pipe, a device or a huge file cannot hold up the other boards'),
  check('outside links', 'src/boards/file.js', "rel.startsWith('..' + path.sep)", 'false', 'pictures and words behind a link out of the project stay out'),
  check('late picture', 'src/boards/file.js', 'get files() { return pictures(c.pictures); }', 'files: pictures(c.pictures)', 'a cached board picks up a late picture but skips a late link outside'),
  check('late link', 'src/boards/file.js', "rel.startsWith('..' + path.sep)", 'false', 'a cached board picks up a late picture but skips a late link outside'),
  check('dimensions', 'src/shipped.js', 's[0] * s[1] > 100e6', 'false', 'a picture with impossible dimensions is not kept'),
  check('private folders', 'src/config.js', 'mode: 0o700', 'mode: 0o755', 'copies and answers are readable only by their owner'),

  check('odd board', 'src/boards/index.js', 'text(own.about || p.about)', 'own.about || p.about', 'one hostile board cannot hide or break the others'),
  check('long inputs', 'src/choices.js', 'const suffix = /\\(', 'const suffix = /\\s*\\(', 'long runs of spaces and words cannot stall the page'),
  check('direction', 'src/choices.js', 'direction.test(value)', 'false', 'words cannot be shown in reverse'),

  check('terminal', 'src/words.js', "String(value).replace", "String(value); return String(value).replace", 'hostile names cannot control the terminal'),

  check('resource isolation', server, "'Cross-Origin-Resource-Policy': 'same-origin'", "'Cross-Origin-Resource-Policy': 'cross-origin'", 'other websites can neither load nor read anything'),
  check('foreign sites', server, "site !== undefined", "false", 'other websites can neither load nor read anything'),
  check('bad paths', server, 'e instanceof URIError', 'false', paths),
  check('shipped project name', 'src/shipped.js', '!/^[\\w.-]+$/.test(p) || ', '', paths),
  check('shipped file name', 'src/shipped.js', '!/^[\\w.-]+$/.test(f) || ', '', paths),
  check('answer types', answers, "typeof q.card !== 'string'", "false", 'a forged card, project or type of value sends nothing'),
  check('swapped film size', server, ' || now.size !== size', '', film),
  check('swapped film time', server, ' || now.mtimeMs !== at', '', film),
  check('downloads', server, 'pipeline(input, res, () => {})', "input.on('error', () => res.destroy()).pipe(res)", 'dropped downloads, long bodies and two thousand requests leave the page answering'),

  check('Kangentic identity', 'src/boards/kangentic.js', "info?.serverInfo?.name !== 'kangentic'", "false", 'answers go only to Kangentic itself', 'test/app.test.js'),
  check('Kangentic address', 'src/boards/kangentic.js', "!['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)", 'false', 'when nothing is paused the answer is left for the next agent, and a closed Kangentic is said so', 'test/app.test.js'),
  check('Beads ambiguous', 'src/boards/beads.js', 'ambiguous || ', '', 'invalid rows and malformed metadata cannot expose raw errors or select another backend', 'test/boards/beads.test.js'),

  check('question ink', 'web/looks/looks.css', '#you .ask{overflow:clip}', '', "a question's letters stay in its own box", 'test/looks-ink.test.js', true),

  check('page escaping', 'web/page.js', 'String(s ?? \'\').replace', "String(s ?? '') || ''.replace", 'Chrome: hostile words in every field stay words on every page', 'test/security.test.js', true),
  check('half character', 'src/words.js', 'text.toWellFormed().replace', 'text.replace', "Chrome: one hostile board cannot hide another's question", 'test/security.test.js', true),
  check('other port', server, ['site !== undefined', "'Cross-Origin-Resource-Policy': 'same-origin'"], ['false', "'Cross-Origin-Resource-Policy': 'cross-origin'"], 'Chrome: another website gets no picture, script, words, frame or answer', 'test/security.test.js', true),
  check('media type', 'src/shipped.js', "'.png': 'image/png'", "'.png': 'text/plain'", 'Chrome: a picture that is really a page is never run', 'test/security.test.js', true),

  check('look file size', 'src/looks/files.js', 's.size > limit || ', '', assets, 'test/looks.test.js'),
  check('look total size', 'src/looks/files.js', ' || total + s.size > 4e6', '', assets, 'test/looks.test.js'),
  check('simple drawings', 'src/looks/files.js', "'svg g path rect", "'script svg g path rect", assets, 'test/looks.test.js'),
  check('question styling', 'src/looks/css.js', '@scope (.look-part) to (#live)', '@scope (body) to (#live)', 'broken, huge and hostile looks leave the same question pixels and send exactly once', 'test/looks.test.js', true),
  check('layout', 'src/looks/css.js', ["const box = ['color'", "if (!v || v.length>400"], ["const box = ['padding','color'", "if (key==='padding') return v; if (!v || v.length>400"], 'every permitted paint leaves every box still, including a scrolled redraw', 'test/looks-page.test.js', true),
  check('shared files', 'src/commands/look.js', 'if (asset) result.set(name,asset.body);', 'result.set(name,source.read(name,4e6));', 'share publishes only used files, never overwrites, and refuses links along the way', 'test/look-command.test.js'),
  check('Beads environment', 'src/boards/beads.js', "BD_NO_HOOKS: '1'", "BD_NO_HOOKS: '0'", 'bd is isolated from the project and inherited settings, custom states and large bare lists work', 'test/boards/beads.test.js'),
  check('Beads redirect', 'src/boards/beads.js', "fs.existsSync(path.join(dir, 'redirect'))", 'false', 'remote, redirected, ambiguous and proxied projects never run bd', 'test/boards/beads.test.js'),
  check('import links', 'src/import.js', 'stat = fs.lstatSync(full)', 'stat = fs.statSync(full)', 'refuses linked pictures, enclosing directories, project folders and JSON', 'test/import.test.js'),
  check('import type', 'src/import.js', '!signature(ext, bytes)', 'false', 'checks signatures as well as the supported extensions and file kind', 'test/import.test.js'),
  check('GitHub folder', 'src/boards/github.js', 'fs.lstatSync(dir).isDirectory()', 'fs.statSync(dir).isDirectory()', 'only an explicitly added folder two levels below github is a repository', 'test/boards/github.test.js'),
  check('GitHub requests', 'src/boards/github.js', 'Object.values(queries).includes(query)', 'query', 'the request boundary refuses options and unrecognised documents before launch', 'test/boards/github.test.js'),
  check('GitHub flags', 'src/boards/github.js', "GH_TELEMETRY: 'false'", "GH_TELEMETRY: 'true'", 'recorded public replies produce eight cards, rate-aware refreshes and a daily replacement', 'test/boards/github.test.js'),
  check('GitHub authors', 'src/boards/github.js', "['OWNER','MEMBER','COLLABORATOR'].includes(comment.authorAssociation)", 'true', 'only trusted questions, owner columns, requested reviews and eligible merges ask for action on GitHub', 'test/boards/github.test.js'),
  check('GitHub pictures', 'src/boards/github.js', '!pictureHosts.includes(url.host)', 'false', 'skip badges, arbitrary origins, credentials, redirects, oversized data and false types', 'test/boards/github.test.js'),
  check('login files', 'src/login/index.js', 'read(file).includes(marker)', 'true', 'strangers, including links to marked files, survive on and off', 'test/login.test.js'),
  check('menu URL', 'menubar/app/AgentTales.swift', '["localhost", "127.0.0.1"].contains(url.host)', 'true', 'the menu accepts only a local HTTP page', 'menubar/app.test.js', true),
  check('Backlog arguments', 'src/boards/backlog.js', "'AgentTales', '--', card.id, String(card.question)", "'AgentTales', card.id, String(card.question)", 'the exact words go after -- with a reference, in this project and offline', 'test/boards/backlog.test.js'),

  check('board contents', 'src/shipped.js', "path.join(home(), 'shipped')", "path.join(home(), '..', 'repo', 'shipped')", 'every kind of board is left exactly as it was'),

  check('collector Git settings', 'src/shipped.js', 'env: guarded()', 'env: process.env', "nothing named in a project's Git settings runs"),
  check('checkout Git settings', 'src/git.js', 'env: guarded(), encoding:', 'env: process.env, encoding:', "nothing named in a project's Git settings runs"),
];

export function changed(p) {
  let text = fs.readFileSync(path.join(root, p.file), 'utf8');
  for (const [i, from] of [p.find].flat().entries()) {
    if (text.split(from).length !== 2) throw Error('Check ' + p.what + ' in ' + p.file);
    text = text.replace(from, () => [p.put].flat()[i]);
  }
  return text;
}

async function run(cwd, p, broken) {
  const pattern = '^' + p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$';
  let output, code = 0;
  const env = { ...process.env, NODE_TEST_CONTEXT: undefined };
  if (p.test === 'menubar/app.test.js') {
    await promisify(execFile)('bash', ['menubar/build.sh'], { cwd, timeout: 60000 });
    env.AGENTTALES_TRY_MENUBAR = '1';
  }
  try {
    const result = await promisify(execFile)(process.execPath,
      ['--test', '--test-reporter=tap', '--test-name-pattern=' + pattern, p.test],
      { cwd, timeout: 60000, env });
    output = result.stdout;
  } catch (e) { output = e.stdout || e.message; code = e.code; }
  const expected = (broken ? 'not ' : '') + 'ok 1 - ' + p.name;
  if (code !== Number(broken) || !output.split(/\r?\n/).includes(expected))
    throw Error(p.what + ': expected ' + expected + '\n' + output.slice(-1600));
}

async function batch(list, count, broken) {
  const tasks = [...list];
  const work = path.join(root, 'build/scratch/node_modules');
  fs.mkdirSync(work, { recursive: true });
  await Promise.all(Array.from({ length: Math.min(count, tasks.length) }, async () => {
    const cwd = fs.mkdtempSync(path.join(work, 'without-'));
    try {
      for (const name of ['bin','docs','skills','examples','menubar','src','test','tools','web','package.json','SECURITY.md'])
        fs.cpSync(path.join(root, name), path.join(cwd, name), {
          recursive: true, filter: file => path.basename(file) !== 'build'
        });
      while (tasks.length) {
        const p = tasks.shift(), file = path.join(cwd, p.file);
        try {
          if (broken) fs.writeFileSync(file, changed(p));
          await run(cwd, p, broken);
          if (broken) console.log('noticed ' + p.what);
        } catch (e) { console.error(e.message); process.exitCode = 1; }
        finally { if (broken) fs.copyFileSync(path.join(root, p.file), file); }
      }
    } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
  }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const words = process.argv.slice(2);
  const applicable = protections.filter(p => {
    if (p.test === 'menubar/app.test.js' && process.platform !== 'darwin') return false;
    if (process.platform === 'win32' && ([backlog, places, commands].includes(p.name) ||
      ['private folders', 'Beads Git', 'saved reply'].includes(p.what))) return false;
    return true;
  });
  const list = applicable.filter(p => words.length === 0 || words.some(word => p.what.includes(word)));
  if (!list.length) throw Error('No matching protections');
  for (const broken of [false, true]) {
    await batch(list.filter(p => !p.chrome), 4, broken);
    await batch(list.filter(p => p.chrome), 1, broken);
    if (process.exitCode) break;
    console.log(list.length, broken ? 'noticed' : 'passed unchanged');
  }
}

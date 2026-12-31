/** Read-only git. --no-optional-locks keeps it from touching the index while an agent is working. */
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { home } from './config.js';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
const run = promisify(execFile);

export async function git(folder, args, { buffer = false } = {}) {
  try {
    const r = await run('git', ['--no-optional-locks', '-C', folder, ...args], { env: guarded(), timeout: 30000, maxBuffer: 200e6, encoding: buffer ? 'buffer' : 'utf8', windowsHide: true });
    return r.stdout;
  } catch { return null; }
}

/** The main checkout a folder belongs to, so that a command run in an agent's worktree finds its project. */
export function mainCheckout(folder) {
  try {
    const d = execFileSync('git', ['-C', folder, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { env: guarded(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return d.replace(/[\\/]\.git$/, '');
  } catch { return folder; }
}

// Use the spelling on disk, including the long name of a Windows short path.
function canonical(folder) {
  try { return fs.realpathSync.native(folder); }
  catch { return path.resolve(folder); }
}

export const sameFolder = (a, b) => canonical(a) === canonical(b);

// Command-scope settings also reach Git invoked by a board command.
export function guarded(env = process.env) {
  const safe = { ...env, GIT_ALLOW_PROTOCOL: 'none', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' };
  let i = Number(env.GIT_CONFIG_COUNT) || 0;
  for (const [key, value] of Object.entries({
    'core.fsmonitor': 'false', 'core.hooksPath': os.devNull, 'log.showSignature': 'false',
    // Automatic cleanup after a commit or fetch can run the project's gc.recentObjectsHook.
    'maintenance.auto': 'false', 'gc.auto': '0',
    'commit.gpgSign': 'false', 'safe.bareRepository': 'explicit'
  })) {
    safe['GIT_CONFIG_KEY_' + i] = key;
    safe['GIT_CONFIG_VALUE_' + i++] = value;
  }
  safe.GIT_CONFIG_COUNT = String(i);
  return safe;
}

// Backlog.md and Beads start Git wherever they need it, and Git starts itself again in submodules. We can't list
// those places in advance, so PATH and GIT_EXEC_PATH lead every one of them here first. This asks the real Git
// what the repository would run, in the folder where it was started, each time.
const checked = String.raw`#!/bin/sh
stop() { echo "$1" > "$AGENTTALES_STOPPED"; echo "AgentTales stopped this Git command ($1)" >&2; exit 128; }
options=
while :; do case $1 in
  -C) # Beads asks where the common Git directory lives. Allow only that query.
    [ "$#" = 4 ] && [ "$3" = rev-parse ] && [ "$4" = --git-common-dir ] || stop command
    exec "$AGENTTALES_GIT" "$@" ;;
  --literal-pathspecs|--no-optional-locks) options="$options $1"; shift ;;
  -c) case $2 in # Git LFS turns its own filters off this way
    filter.lfs.clean=|filter.lfs.smudge=|filter.lfs.process=|filter.lfs.required=false) options="$options -c $2"; shift 2 ;;
    *) stop command ;;
  esac ;;
  *) break ;;
esac; done
command=$1 quiet=
[ $# -gt 0 ] && shift
case $command in
  # The tested forms of these queries need no project programs.
  cat-file|config|for-each-ref|ls-tree|merge-base|remote|rev-list|rev-parse|var|version) exec "$AGENTTALES_GIT" $options $command "$@" ;;
  worktree) [ "$1" = list ] || stop command; exec "$AGENTTALES_GIT" worktree "$@" ;;
  hook) exit 0 ;;
  fetch) echo 'AgentTales keeps this command offline' >&2; exit 128 ;;
  diff|log) quiet='--no-ext-diff --no-textconv' ;;
  symbolic-ref) [ "$#" = 2 ] && [ "$1" = --short ] && [ "$2" = HEAD ] || stop command ;;
  add|branch|commit|commit-tree|hash-object|ls-files|read-tree|status|update-index|update-ref|write-tree) ;;
  *) stop command ;;
esac
# Match names byte by byte, even when they contain invalid UTF-8.
settings() { LC_ALL=C "$AGENTTALES_GIT" config --includes --show-scope --get-regexp '^(hook|filter|lfs)\..*\.(command|clean|smudge|process|path)$' "$@"; }
# A newline in a value could look like another setting. Only exit 1 means no match.
settings '
' > /dev/null
[ $? = 1 ] || stop settings
found=$(settings)
[ $? -le 1 ] || stop settings
tab=$(printf '\t')
while IFS= read -r line; do case $line in
  ''|"system$tab"*|"global$tab"*|"command$tab"*) ;;
  "local$tab"'filter.lfs.clean git-lfs clean -- %f') ;;
  "local$tab"'filter.lfs.smudge git-lfs smudge -- %f'|"local$tab"'filter.lfs.smudge git-lfs smudge --skip -- %f') ;;
  "local$tab"'filter.lfs.process git-lfs filter-process'|"local$tab"'filter.lfs.process git-lfs filter-process --skip') ;;
  *) stop settings ;;
esac; done <<END
$found
END
exec "$AGENTTALES_GIT" $options "$command" $quiet "$@"
`;

const runs = file => {
  try { fs.accessSync(file, fs.constants.X_OK); return fs.statSync(file).isFile(); } catch { return false; }
};
/** An environment in which a board's command finds only the checked Git. stopped() says why it refused, once. */
export function supervised(env, dirs, platform = process.platform) {
  // A script can't stand in for git.exe. Without any Git, Backlog.md refuses in a Git project and works elsewhere.
  if (platform === 'win32') {
    const left = dirs.filter(d => !['exe', 'cmd', 'bat', 'com'].some(x => fs.existsSync(path.join(d, 'git.' + x))));
    return { env: { ...env, PATH: left.join(path.delimiter) }, stopped: () => '' };
  }
  const dir = path.resolve(home(), 'git'), file = path.join(dir, 'git'), note = path.join(dir, 'stopped-' + randomUUID());
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() || !runs(file) || fs.readFileSync(file, 'utf8') !== checked) {
    const next = file + '.' + randomUUID();
    fs.writeFileSync(next, checked, { flag: 'wx', mode: 0o700 });
    fs.renameSync(next, file);
  }
  fs.accessSync(file, fs.constants.X_OK); // Never fall through to an unchecked Git on a noexec volume.
  return {
    env: { ...env, PATH: [dir, ...dirs].join(path.delimiter), GIT_EXEC_PATH: dir, AGENTTALES_STOPPED: note,
      AGENTTALES_GIT: dirs.map(d => path.join(d, 'git')).find(runs) || path.join(dir, 'none') },
    stopped() {
      try { const why = fs.readFileSync(note, 'utf8').trim(); fs.unlinkSync(note); return why; } catch { return ''; }
    },
  };
}

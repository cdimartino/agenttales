import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../cli.js';

const usual = 'dev.agenttales.login';

export function places({ platform = process.platform, env = process.env, homedir = os.homedir(),
  tmpdir = os.tmpdir(), uid = process.getuid?.(), root = ROOT, run } = {}) {
  const label = env.AGENTTALES_LOGIN_LABEL ?? usual;
  if (!/^[A-Za-z0-9][\w.-]{0,80}$/.test(label)) throw new Error('Use a short login label with letters, digits, dots, dashes or underscores.');
  const win = platform === 'win32', pathType = win ? path.win32 : path.posix;
  const { resolve, join } = pathType;
  const home = resolve(env.AGENTTALES_HOME || join(homedir, '.agenttales'));
  const dir = join(home, label === usual ? 'login' : 'login-' + label);
  const entry = {
    darwin: () => join(homedir, 'Library/LaunchAgents', label + '.plist'),
    linux: () => resolve(env.XDG_CONFIG_HOME || join(homedir, '.config'), 'systemd/user', (label === usual ? 'agenttales' : label) + '.service'),
    win32: () => join(env.APPDATA || join(homedir, 'AppData/Roaming'), 'Microsoft/Windows/Start Menu/Programs/Startup',
      (label === usual ? 'AgentTales' : label) + '.cmd'),
  }[platform]?.();
  const script = win ? null : join(dir, 'AgentTales');
  const record = join(dir, 'login.json'), log = join(dir, 'log.txt'), old = join(dir, 'log.old.txt'), state = join(dir, 'state.json');
  const variables = { AGENTTALES_HOME: home, AGENTTALES_LOGIN_LABEL: label };
  for (const key of ['KANGENTIC_DATA_DIR', 'XDG_CONFIG_HOME']) if (env[key]) variables[key] = resolve(env[key]);
  return { env, platform, uid, run, homedir, tmpdir, root, label, home, dir, entry, script, record, log, old, state,
    pathType, variables, files: [entry, script, record].filter(Boolean) };
}

export function executable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch { return false; }
}

// Keep a durable link (e.g. Homebrew's bin/node) across upgrades, never a session's whole PATH.
export function programs({ platform, pathType, homedir, tmpdir, root, env }) {
  const { join, dirname, delimiter, isAbsolute, resolve, sep } = pathType;
  const win = platform === 'win32';
  const dirs = (env.PATH || env.Path || '').split(delimiter).filter(d => isAbsolute(d)
    && !/[\\/](fnm_multishells|_npx)([\\/]|$)/i.test(d)
    && !(resolve(d) + sep).startsWith(resolve(tmpdir) + sep));
  const node = dirs.map(d => join(d, win ? 'node.exe' : 'node')).find(file =>
    executable(file) && fs.realpathSync(file) === fs.realpathSync(process.execPath)) || process.execPath;
  const git = win ? null : dirs.find(d => executable(join(d, 'git')));
  const paths = win ? dirs : [...new Set([dirname(node), git, '/opt/homebrew/bin', '/usr/local/bin',
    '/home/linuxbrew/.linuxbrew/bin', join(homedir, '.volta/bin'), join(homedir, '.local/share/mise/shims'),
    join(homedir, '.asdf/shims'), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].filter(d => d && !d.includes(':')))];
  return { node, app: join(root, 'bin/agenttales.js'), paths };
}

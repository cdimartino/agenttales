import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readJson } from '../config.js';
import { cmd, plist, unit } from './files.js';
import { programs } from './places.js';

function run(name, args) {
  const r = spawnSync(name, args, { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  return { code: r.status, out: r.error?.message || (r.stderr + r.stdout).trim() };
}

export async function startHidden(p) {
  if (!fs.existsSync(p.record)) throw new Error('Run "agenttales login on" first.');
  const child = spawn(process.execPath, [programs(p).app, 'login', 'run'], {
    detached: true, windowsHide: true, stdio: 'ignore', cwd: p.home, env: { ...p.env, ...p.variables },
  });
  await once(child, 'spawn');
  child.unref();
}

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

export function system(p) {
  const invoke = p.run || run;
  const wait = p.sleep || sleep;
  const check = ({ code, out }, message) => {
    if (code !== 0) throw new Error(`${message} ${out}`);
  };
  if (p.platform === 'darwin') {
    const domain = 'gui/' + p.uid, target = domain + '/' + p.label;
    const ctl = (...args) => invoke('launchctl', args);
    const loaded = () => {
      const result = ctl('print', target);
      if (result.code === 113) return false;
      check(result, 'Could not check the login item.');
      return true;
    };
    return {
      text: plist, loaded, plan: `launchctl bootstrap ${domain} ${p.entry}`,
      async unload() {
        const result = ctl('bootout', target);
        if (result.code !== 3) check(result, 'Could not stop the login item.');
        // bootout returns before the old process has released the port.
        for (let i = 0; i < 100; i++) {
          if (!loaded()) return;
          await wait(100);
        }
        throw new Error('The login item is still stopping. Try again in a moment.');
      },
      async load() {
        let r = ctl('bootstrap', domain, p.entry);
        if (r.code === 5 && !loaded()) {
          await wait(500);
          r = ctl('bootstrap', domain, p.entry);
        }
        check(r, 'Could not start AgentTales. Check System Settings, General, Login Items.');
      },
    };
  }
  if (p.platform === 'linux') {
    const name = path.basename(p.entry);
    const ctl = (...args) => invoke('systemctl', ['--user', ...args]);
    const reload = () => check(ctl('daemon-reload'), 'Could not reload user services.');
    return {
      text: unit,
      // The keeper exits deliberately at the retry limit. The unit stays enabled.
      loaded: state => ctl('is-enabled', name).code === 0 && (state === 'gave-up' || ctl('is-active', name).code === 0),
      plan: `systemctl --user daemon-reload\nsystemctl --user enable --now ${name}\nThis creates a link in ${path.join(path.dirname(p.entry), 'default.target.wants', name)}.`,
      ready() { check(ctl('show-environment'), 'This login needs a running systemd user manager.'); },
      unload() { check(ctl('disable', '--now', name), 'Could not stop the user service.'); },
      load() { reload(); check(ctl('enable', '--now', name), 'Could not start the user service.'); },
      reload,
    };
  }
  if (p.platform === 'win32') return {
    text: cmd, plan: 'Start AgentTales in the background now and at login.',
    load: () => (p.start || startHidden)(p),
    async unload() {
      // The record is the stop signal. Never kill a process named in a stale file.
      const state = readJson(p.state, {});
      fs.rmSync(p.record, { force: true });
      if (state?.state === 'gave-up' || state?.state === 'stopped') return;
      for (let i = 0; i < 100; i++) {
        if (!alive(state?.pid)) return;
        await wait(100);
      }
      throw new Error('AgentTales is still stopping. Try again in a moment.');
    },
  };
  throw new Error('Starting at login is unavailable on this system. See docs/start-at-login.md.');
}

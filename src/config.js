/** Where AgentTales keeps its own things. It never writes inside your projects or your board. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspect } from 'node:util';

// Keep Windows from looking for git.exe or cmd.exe in the project before PATH.
if (process.platform === 'win32') process.env.NoDefaultCurrentDirectoryInExePath = '1';

export const home = () => process.env.AGENTTALES_HOME || path.join(os.homedir(), '.agenttales');
export const DEFAULT_PORT = 4870;

// Another program can briefly hold a file open without sharing it on Windows.
function retryHeld(run) {
  for (let attempt = 1; ; attempt++) {
    try { return run(); }
    catch (e) {
      if (process.platform !== 'win32' || attempt >= 10 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}

export function readJson(file, empty) {
  let text;
  try { text = retryHeld(() => fs.readFileSync(file, 'utf8')); }
  catch (cause) {
    if (cause.code === 'ENOENT' || cause.code === 'ENOTDIR') return empty;
    const error = new Error(`Check that you can open ${file} and try again.`, { cause });
    error.code = cause.code;
    error[inspect.custom] = () => error.message; // Keep server logs as brief as the CLI.
    throw error;
  }
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch (e) {
    e.message = `${file} isn't valid JSON: ${e.message}`;
    throw e;
  }
}

/** Written beside the real file and moved into place, so a crash can't leave half a file. */
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const t = `${file}.${process.pid}.new`;
  fs.writeFileSync(t, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  try { retryHeld(() => fs.renameSync(t, file)); }
  catch (e) {
    try { fs.rmSync(t, { force: true }); } catch { /* Report the original failure. */ }
    throw e;
  }
}

export const configFile = () => path.join(home(), 'config.json');
export function loadConfig() {
  const c = readJson(configFile(), {});
  return { port: c.port || DEFAULT_PORT, projects: c.projects || {}, folders: c.folders || [], boards: c.boards || {}, readOnly: !!c.readOnly };
}
export const saveConfig = c => writeJson(configFile(), c);

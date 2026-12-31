import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';

// Windows cannot execute a script by its shebang. Substitute the interpreter
// only for the exact fixture selected by the real bd.exe search. The child,
// its arguments, environment, pipes and cancellation still go through execFile.
function useNode(program) {
  const original = childProcess.execFile;
  const pending = new Set();
  childProcess.execFile = (file, ...rest) => {
    if (file !== program) return original(file, ...rest);
    const child = original(process.execPath, [program + '.cjs', ...rest[0]], ...rest.slice(1));
    const closed = new Promise(resolve => child.once('close', resolve));
    pending.add(closed);
    closed.then(() => pending.delete(closed));
    return child;
  };
  syncBuiltinESMExports();
  return {
    idle: () => Promise.all(pending),
    restore() { childProcess.execFile = original; syncBuiltinESMExports(); },
  };
}

// Only the CLI subprocesses in these tests preload this module with a path.
const preload = new URL(import.meta.url).searchParams.get('fixture');
if (preload) useNode(preload);

export function fakeBd(bin, script, windows = process.platform === 'win32') {
  if (!windows) {
    fs.writeFileSync(path.join(bin, 'bd'), '#!' + process.execPath + '\n' + script, { mode: 0o755 });
    return { idle() {}, restore() {}, env: () => process.env };
  }
  const program = path.join(fs.realpathSync(bin), 'bd.exe');
  fs.writeFileSync(program, '');
  fs.writeFileSync(program + '.cjs', script);
  const url = new URL(import.meta.url);
  url.searchParams.set('fixture', program);
  return { ...useNode(program), env: () => ({ ...process.env, NODE_OPTIONS: '--import=' + url.href }) };
}

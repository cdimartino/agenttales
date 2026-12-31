import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';

// Windows cannot execute a script by its shebang. Substitute the interpreter
// only for the exact fixture selected by the real bd.exe search. The child,
// its arguments, environment, pipes and cancellation still go through execFile.
function useNode(program) {
  const original = childProcess.execFile;
  childProcess.execFile = (file, ...rest) => file === program
    ? original(process.execPath, [program + '.cjs', ...rest[0]], ...rest.slice(1))
    : original(file, ...rest);
  syncBuiltinESMExports();
  return () => { childProcess.execFile = original; syncBuiltinESMExports(); };
}

// Only the CLI subprocesses in these tests preload this module with a path.
const preload = new URL(import.meta.url).searchParams.get('fixture');
if (preload) useNode(preload);

export function fakeBd(bin, script, windows = process.platform === 'win32') {
  if (!windows) {
    fs.writeFileSync(path.join(bin, 'bd'), '#!' + process.execPath + '\n' + script, { mode: 0o755 });
    return { restore() {}, env: () => process.env };
  }
  const program = path.join(fs.realpathSync(bin), 'bd.exe');
  fs.writeFileSync(program, '');
  fs.writeFileSync(program + '.cjs', script);
  const url = new URL(import.meta.url);
  url.searchParams.set('fixture', program);
  return { restore: useNode(program), env: () => ({ ...process.env, NODE_OPTIONS: '--import=' + url.href }) };
}

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { room } from '../help.js';

test('the two files in the guide work, including the mistakes and the CLI example', t => {
  const root = path.resolve(import.meta.dirname, '../..'), dir = room(t);
  const guide = fs.readFileSync(path.join(root, 'docs/boards.md'), 'utf8');
  const blocks = Object.fromEntries([...guide.matchAll(/^```js\n(\/\/ ([\w./-]+)\n[\s\S]*?)^```/gm)].map(m => [m[2], m[1]]));
  const source = 'src/boards/jotter.js', suite = 'test/boards/jotter.test.js';
  assert.ok(blocks[source] && blocks[suite], 'Include the two complete Jotter files');
  for (const file of ['bin', 'src', 'web', 'package.json', 'test/help.js', 'test/boards/shared.js', 'test/boards/all.test.js'])
    fs.cpSync(path.join(root, file), path.join(dir, file), { recursive: true });
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  function run(code, message, ...args) {
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', env });
    const output = r.stdout + r.stderr;
    assert.equal(r.status, code, output.slice(-2000));
    assert.ok(output.includes(message), output.slice(-2000));
    assert.ok(guide.includes(message), 'Show this output in the guide: ' + message);
  }
  const write = code => fs.writeFileSync(path.join(dir, source), code);
  const probe = ['--input-type=module', '-e', "import {findProjects} from './src/boards/index.js'; console.log((await findProjects({folders:[],projects:{}})).problems[0]?.problem)"];
  write('');
  run(0, 'src/boards/jotter.js has no default export', ...probe);
  write(blocks[source].split('  stamp(')[0] + '};');
  run(0, 'src/boards/jotter.js has no stamp()', ...probe);
  write(blocks[source]);
  run(0, 'undefined', ...probe);
  assert.ok(guide.includes('`undefined`'), 'Explain the output of probe with a complete board');
  // Keep the check for missing tests independent of the other installed readers.
  for (const name of fs.readdirSync(path.join(root, 'test/boards'))) if (name.endsWith('.test.js') && name !== path.basename(suite))
    fs.copyFileSync(path.join(root, 'test/boards', name), path.join(dir, 'test/boards', name));
  run(1, 'src/boards/jotter.js has no tests. Make test/boards/jotter.test.js as docs/boards.md shows.',
    '--test', '--test-name-pattern=every board runs', 'test/boards/all.test.js');
  fs.writeFileSync(path.join(dir, suite), blocks[suite]);
  run(0, 'Jotter: 5,000 cards', '--test', '--test-reporter=spec', suite);
  write(blocks[source].replace('id, title, state,', "id, title, state: state === 'done' ? 'finished' : state,"));
  run(1, 'Card 3 (“Rain”): state is “finished”. Use done, doing, todo or planned.', '--test', '--test-reporter=spec', suite);
  write(blocks[source]);
  fs.mkdirSync(path.join(dir, 'boats'));
  fs.writeFileSync(path.join(dir, 'boats/jotter.txt'), '1 todo Sail\n2 doing Hull\n3 done Rain\n');
  run(0, 'Watching boats (Jotter).', 'bin/agenttales.js', 'add', 'boats');
  run(0, 'boats: 1 of 3 done, 1 paused', 'bin/agenttales.js', 'status');
});

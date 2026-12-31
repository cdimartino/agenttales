// Run separately. Count only WebKit processes born during these two opens.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';

const ps = (...args) => execFileSync('ps', args, { encoding: 'utf8' }).trim();
const helpers = () => new Map(ps('-axww', '-o', 'pid=,comm=').split('\n').flatMap(line => {
  const match = line.match(/^\s*(\d+) .*com\.apple\.WebKit\.(GPU|Networking|WebContent)$/);
  return match ? [[match[1], match[2]]] : [];
}));
function memory(pid, name) {
  const output = execFileSync('footprint', ['-p', String(pid)], { encoding: 'utf8', maxBuffer: 16e6 });
  const line = output.split('\n').find(line => line.includes('Footprint:'));
  console.log(name, line);
  const [, size, unit] = line.match(/Footprint:\s*([\d.]+)\s*([KMG])/);
  return Number(size) * { K: 1/1024, M: 1, G: 1024 }[unit];
}
const cpu = pid => ps('-p', String(pid), '-o', 'time=').split(':').reduce((n, part) => n * 60 + Number(part), 0);
const before = helpers();
const app = spawn('menubar/build/AgentTalesCheck.app/Contents/MacOS/AgentTalesCheck', ['--idle', '--demo'],
  { stdio: ['ignore', 'pipe', 'inherit'], timeout: 125000 });
const done = once(app, 'exit');
let opened, start, fresh, total, seconds;
try {
  for await (const line of createInterface({ input: app.stdout })) {
    const { phase } = JSON.parse(line);
    if (phase === 'fresh') {
      fresh = memory(app.pid, 'Fresh');
      const node = ps('-ax', '-o', 'pid=,ppid=,comm=').split('\n')
        .map(row => row.trim().split(/\s+/)).find(([, parent, command]) => parent === String(app.pid) && command.endsWith('/node'));
      if (node) memory(node[0], 'Demo server (separate)');
    }
    if (phase === 'opened') {
      opened = [...helpers()].filter(([pid]) => !before.has(pid));
      console.log('While open', opened);
      assert.ok(opened.some(([, name]) => name === 'WebContent'));
    }
    if (phase === 'closed') {
      const alive = helpers();
      total = memory(app.pid, 'After close');
      for (const [pid, name] of opened) if (alive.has(pid)) total += memory(pid, name);
      console.log('Total MB', total);
      start = cpu(app.pid);
    }
    if (phase === 'minute') {
      seconds = cpu(app.pid) - start;
      console.log('CPU seconds in one minute', seconds.toFixed(2));
    }
  }
  assert.equal((await done)[0], 0);
  assert.ok(fresh < 60 && total < 60 && seconds < 0.6);
} finally {
  app.kill();
  await done;
}

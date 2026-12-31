import { printable } from '../words.js';
import { spawn } from 'node:child_process';
import { me, notices, settings } from '../first-run.js';
import { serve } from '../server.js';
import { Watch } from '../watch.js';
import { fail, out } from '../cli.js';

export const order = 10;
export const help = `  agenttales                    open the dashboard`;
export const options = { port: { type: 'string' }, 'no-open': { type: 'boolean' }, 'read-only': { type: 'boolean' } };

export const run = v => open(v);

export async function open(v, demo) {
  const c = settings(), port = v.port === undefined ? c.port : Number(v.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) return fail('--port needs a number from 0 to 65535');
  const watch = new Watch(m => console.error(printable(m))); await watch.start();
  let server;
  try { server = await serve(watch, { port, readOnly: v['read-only'] || c.readOnly }); } catch (e) {
    const pending = watch.stop();
    if (demo) await pending;
    if (e.code !== 'EADDRINUSE') throw e;
    const there = await fetch(`http://127.0.0.1:${port}/api/projects`, { redirect: 'error', signal: AbortSignal.timeout(2000) }).then(r => r.json()).then(j => Array.isArray(j.projects), () => false);
    if (there) { out(`AgentTales is already running at http://localhost:${port}`); notices(watch).forEach(out); if (!v['no-open']) browse(`http://localhost:${port}`); return 0; }
    return fail(`Something else is using port ${port}. Try "${me()} --port 0".`);
  }
  const signals = ['SIGINT', 'SIGTERM'];
  if (demo && process.platform !== 'win32') signals.push('SIGHUP');
  // Ctrl+C reaches the whole group and npx can forward it again during cleanup.
  const { promise: stopping, resolve: stop } = Promise.withResolvers();
  for (const signal of signals) process.on(signal, stop);
  try {
    demo?.(server.address().port);
    const url = `http://localhost:${server.address().port}`, n = watch.state.size;
    out(`AgentTales is at ${url}, showing ${n} project${n === 1 ? '' : 's'}. Press Ctrl+C to stop it.`);
    notices(watch).forEach(out);
    if (!v['no-open']) browse(url);
    await stopping;
  } finally {
    const pending = watch.stop();
    server.close(); server.closeAllConnections();
    if (demo) {
      // withDemo removes the files after open returns. Finish any late copies
      // and keep catching forwarded interrupts until the demo process exits.
      await pending;
    } else {
      for (const signal of signals) process.off(signal, stop);
    }
  }
  return 0;
}

function browse(url) {
  const [c, a] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

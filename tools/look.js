/** node tools/look.js [/p/project] [--out build/look] [--from another-copy]
 *  node tools/look.js --ready   Check the sandbox without starting Chrome. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chrome, ready, start } from '../src/chrome.js';
export { blocked, ready, firstStart, chrome } from '../src/chrome.js';

async function main() {
  const { positionals, values: { from = path.join(import.meta.dirname, '..'), out = 'build/look', ready: check } } =
    parseArgs({ allowPositionals: true, options: { from: { type: 'string' }, out: { type: 'string' }, ready: { type: 'boolean' } } });
  if (check) return ready();
  const browser = await chrome();
  const demo = start(process.execPath, [path.resolve(from, 'bin/agenttales.js'), 'demo', '--no-open'], 'stdout', /http:\/\/localhost:\d+(?=,)/);
  const interrupt = () => demo.stop();
  process.once('SIGINT', interrupt);
  try {
    const base = (await demo.ready).replace('localhost', '127.0.0.1');
    const { projects } = await (await fetch(base + '/api/projects')).json();
    const pages = ['/', ...projects.map(p => '/p/' + p.slug)];
    fs.mkdirSync(out, { recursive: true });
    for (const route of positionals.length ? positionals : pages) {
      if (!pages.includes(route)) throw new Error('No demo page at ' + route);
      for (const dark of [false, true]) for (const width of [1280, 375]) {
        const page = await browser.open(base + route, { width, dark });
        const file = path.join(out, `${route.slice(3) || 'home'}-${dark ? 'dark' : 'light'}-${width === 375 ? 'narrow' : 'wide'}.png`);
        await page.picture(file);
        if (page.errors.length) throw new Error(page.errors.join('\n'));
        console.log(file);
        await page.close();
      }
    }
  } finally {
    process.removeListener('SIGINT', interrupt);
    await Promise.all([demo.stop(), browser.close()]);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(e.message); process.exitCode = 1; });
}

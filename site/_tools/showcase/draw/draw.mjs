// node site/_tools/showcase/draw/draw.mjs. Draws the results the three made-up projects show off.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { browser } from '../../browser.js';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { examples } from '../../../../src/demo.js';
import { sounds } from './sound.mjs';

const here = import.meta.dirname;
const record = path.join(here, 'drawn.json');
const check = process.argv.includes('--check');
const original = check && JSON.parse(fs.readFileSync(record));
const platform = process.platform + '-' + process.arch;
const scratch = path.resolve(examples, '../build/scratch');
fs.mkdirSync(scratch, { recursive: true });
const frames = fs.mkdtempSync(path.join(scratch, 'film-'));
const home = check ? frames : examples;
const files = http.createServer((q, r) => { const f = path.join(here, path.basename(q.url)); if (!fs.existsSync(f)) return r.writeHead(204).end(); r.writeHead(200, { 'Content-Type': f.endsWith('html') ? 'text/html' : 'application/json' }); r.end(fs.readFileSync(f)); });
const stills = { offline: 'ridgeline/pictures/maps-with-no-signal.png', battery: 'ridgeline/pictures/battery-before-and-now.png', low: 'stockwell/pictures/three-things-to-order.png', order: 'stockwell/pictures/an-order-ready-to-send.png', hours: 'stockwell/pictures/sales-by-hour.png', latency: 'switchover/pictures/checkout-before-and-after.png', dry: 'switchover/pictures/a-day-of-refunds-replayed.png' };

const film = 'ridgeline/pictures/following-a-route.mp4';
const names = [...Object.values(stills), film, ...Object.keys(sounds)];
async function draw() {
  let encoder;
  try { encoder = execFileSync('ffmpeg', ['-version'], { encoding:'utf8' }).split('\n')[0]; }
  catch (e) { if (!check || e.code !== 'ENOENT') throw e; }
  if (check && (original.platform !== platform || original.encoder !== encoder))
    return console.log('Checked saved bytes only. Platform or ffmpeg differs from the drawing machine.');
  for (const file of names) fs.mkdirSync(path.dirname(path.join(home, file)), { recursive:true });
  await new Promise(r => files.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${files.address().port}/screens.html`;
  let chrome;
  await browser(async page => {
    await page(960, false, async ({ call }) => { chrome = (await call('Browser.getVersion')).product; });
    if (check && original.chrome !== chrome) return;
    const shot = async (call, file, format = 'png') => fs.writeFileSync(file, Buffer.from((await call('Page.captureScreenshot', { format, ...(format === 'jpeg' && { quality: 92 }) })).data, 'base64'));
    await Promise.all([
      page(960, false, async ({ call, evaluate, until }) => {
        await call('Page.navigate', { url }); await until('!!window.draw');
        for (const [name, file] of Object.entries(stills)) { await evaluate(`draw('${name}')`); await shot(call, path.join(home, file)); }
      }, 600, 2),
      ...[0, 1, 2].map(k => page(960, false, async ({ call, evaluate, until }) => {
        await call('Page.navigate', { url }); await until('!!window.draw');
        for (let i = k; i < 192; i += 3) { await evaluate(`draw('follow', ${Math.min(1, i / 180)})`); await shot(call, path.join(frames, String(i).padStart(3, '0') + '.jpg'), 'jpeg'); }
      }, 600, 1)),
    ]);
  });
  if (check && chrome !== original.chrome) return console.log('Checked saved bytes only. Chrome differs from the drawing machine.');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '24', '-i', path.join(frames, '%03d.jpg'), '-c:v', 'libx264', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(home, film)]);
  for (const [name, generate] of Object.entries(sounds)) fs.writeFileSync(path.join(home, name), generate());
  const drawn = { platform, chrome, encoder, files: {} };
  for (const name of names) {
    drawn.files[name] = createHash('sha256').update(fs.readFileSync(path.join(home, name))).digest('hex');
  }
  if (check) assert.deepEqual(drawn, original);
  else fs.writeFileSync(record, JSON.stringify(drawn, null, 2) + '\n');
}

try { await draw(); }
catch (e) {
  if (!check || e.code !== 'NO_CHROME') throw e;
  console.log('Checked saved bytes only. No Chrome to redraw them.');
} finally {
  files.close();
  fs.rmSync(frames, { recursive:true, force:true });
}

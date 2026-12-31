// node tools/take-pictures.js [--check]. Stage a complete set before replacing anything.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { ready } from './look.js';
import { names, projects, root } from '../site/_tools/showcase/board.mjs';

const showcase = path.join(root, 'site/_tools/showcase');
const copies = {
  'show/boot.svg': 'ridgeline/.agenttales/look/boot.svg',
  'show/hills.svg': 'ridgeline/.agenttales/look/hills.svg',
  'show/box.svg': 'stockwell/.agenttales/look/box.svg',
  'show/plug.svg': 'switchover/.agenttales/look/plug.svg',
  'show/following-a-route.mp4': 'ridgeline/pictures/following-a-route.mp4',
  'off-route.wav': 'ridgeline/pictures/off-route.wav',
};
const stills = ['ridgeline/pictures/maps-with-no-signal', 'stockwell/pictures/an-order-ready-to-send',
  'switchover/pictures/checkout-before-and-after'];
const pairs = ['show/all', 'show/ridgeline-ask', 'show/ridgeline-open',
  ...names.flatMap(n => ['show/' + n + '-page', 'show/' + n + '-phone']),
  'projects', 'find', 'not-shown', 'failures', 'browser-demo', 'look-made', 'gallery', 'map', 'focus',
  'sign-off', 'progress', 'figures', 'next', 'question', 'draft', 'feedback', 'looking', 'picked', 'found',
  'broken', 'empty', 'saved', 'read-only'];
export const pictures = [...Object.keys(copies), ...stills.map(f => 'show/' + path.basename(f) + '.webp'),
  'share.png', 'icon.png', 'show/following-a-route.webp', 'screens-light.webp', 'screens-night.webp',
  ...['answer', 'results', 'live'].flatMap(n => [n + '.webp', n + '.mp4']), ...pairs.flatMap(n => [n + '.webp', n + '-dark.webp'])]
  .map(file => 'site/pictures/' + file)
  .concat(['guide', 'ridgeline'].flatMap(name => ['docs/pictures/' + name + '.webp', 'docs/pictures/' + name + '-dark.webp']));

function artwork(stage) {
  const file = name => path.join(stage, 'site/pictures', name);
  for (const [name, source] of Object.entries(copies)) fs.copyFileSync(path.join(projects, source), file(name));
  for (const source of stills) execFileSync('cwebp', ['-quiet', '-q', '80', '-resize', '1200', '750',
    path.join(projects, source + '.png'), '-o', file('show/' + path.basename(source) + '.webp')]);
  const frame = path.join(stage, 'poster.png');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', '4.5', '-i', file('show/following-a-route.mp4'), '-frames:v', '1', frame]);
  execFileSync('cwebp', ['-quiet', '-q', '80', frame, '-o', file('show/following-a-route.webp')]);
}

async function main(check) {
  const outputOnly = process.argv.includes('--output');
  if (!outputOnly) ready();
  const scratch = path.join(root, 'build/scratch');
  fs.mkdirSync(scratch, { recursive: true });
  const stage = fs.mkdtempSync(path.join(scratch, 'pictures-'));
  let child, stopped = false;
  const interrupt = () => { stopped = true; child?.kill(); };
  process.on('SIGTERM', interrupt);
  process.on('SIGINT', interrupt);
  async function capture(...args) {
    child = spawn(process.execPath, args, { cwd: showcase, stdio: 'inherit', env: { ...process.env, PICTURE_ROOT: stage } });
    const [code] = await once(child, 'close');
    child = null;
    if (stopped || code !== 0) throw Error('Capture stopped: ' + args.join(' '));
  }
  try {
    const { withOutput } = await import('../site/_tools/showcase/output.mjs');
    const page = path.join(root, 'site/features.html');
    const before = fs.readFileSync(page, 'utf8'), after = await withOutput(before);
    if (stopped) throw Error('Capture stopped');
    if (check && before !== after) {
      console.error('Differs: site/features.html');
      process.exitCode = 1;
    }
    if (outputOnly) {
      if (!check && before !== after) fs.writeFileSync(page, after);
      return;
    }
    fs.mkdirSync(path.join(stage, 'site/pictures/show'), { recursive: true });
    artwork(stage);
    for (const name of names) await capture('capture.mjs', name);
    await capture('all.mjs');
    await capture('share.mjs');
    for (const source of ['tour', 'empty', 'demo', 'answers', 'guide']) await capture('features.mjs', source);
    const record = 'site/_tools/showcase/taken.json';
    const versions = {
      platform: process.platform + '-' + process.arch,
      chrome: fs.readFileSync(path.join(stage, 'chrome'), 'utf8'),
      encoder: execFileSync('ffmpeg', ['-version'], { encoding: 'utf8' }).split('\n')[0],
      webp: execFileSync('cwebp', ['-version'], { encoding: 'utf8' }).trim(),
    };
    fs.mkdirSync(path.dirname(path.join(stage, record)), { recursive: true });
    fs.writeFileSync(path.join(stage, record), JSON.stringify(versions, null, 2) + '\n');
    const changed = [record, ...pictures].filter(name => {
      const data = fs.readFileSync(path.join(stage, name)), target = path.join(root, name);
      return !fs.existsSync(target) || !data.equals(fs.readFileSync(target));
    });
    if (check) {
      if (changed.includes(record)) console.error('Capture versions differ:', versions);
      for (const name of changed) console.error('Differs:', name);
      if (changed.length) process.exitCode = 1;
      else if (!process.exitCode) console.log(pictures.length + ' files match byte for byte.');
    } else {
      if (before !== after) fs.writeFileSync(page, after);
      for (const name of changed) {
        const target = path.join(root, name);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(stage, name), target);
      }
    }
  } finally {
    process.off('SIGTERM', interrupt);
    process.off('SIGINT', interrupt);
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await main(process.argv.includes('--check'));

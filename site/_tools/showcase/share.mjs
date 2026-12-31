import fs from 'node:fs';
import path from 'node:path';
import { browser } from '../browser.js';
import { dest, out, root, checkText } from './board.mjs';
import { serveFiles } from './static.mjs';

const dir = fs.mkdtempSync(path.join(dest, 'share-'));
try {
  fs.copyFileSync(path.join(import.meta.dirname, 'share.html'), path.join(dir, 'index.html'));
  fs.copyFileSync(path.join(root, 'site/icon.svg'), path.join(dir, 'icon.svg'));
  fs.copyFileSync(path.join(out, 'show/ridgeline-page.webp'), path.join(dir, 'ridgeline.webp'));
  await serveFiles(dir, url => browser(async page => {
    for (const [name, width, height] of [['share', 1200, 630], ['icon', 180, 180]]) {
      await page(width, false, async ({ call, until, evaluate }) => {
        await call('Page.navigate', { url: url + '#' + name });
        await until("document.readyState === 'complete' && !!document.querySelector('h1')");
        await evaluate('Promise.all([...document.images].map(i => i.decode()))');
        checkText(await evaluate('document.body.innerText'));
        const { data } = await call('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(data, 'base64'));
      }, height);
    }
  }));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

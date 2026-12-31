// node site/_tools/showcase/all.mjs
import { photograph, take } from './board.mjs';

await photograph('all', async ({ page, app }) => {
  const url = await app();
  await Promise.all([false, true].map(dark => take(page, url, dark, 1000, 900, async ({ shot, evaluate }) => {
    const height = await evaluate("Math.ceil(document.querySelector('main').getBoundingClientRect().bottom + scrollY)");
    await shot('show/all', { x: 0, y: 0, width: 1000, height });
  })));
});

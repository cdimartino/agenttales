// node site/_tools/showcase/capture.mjs <project>
import { photograph, take } from './board.mjs';

const name = process.argv[2], base = 'show/' + name + '-';
await photograph(name, async ({ page, app }) => {
  for (const dark of [false, true]) {
    const url = await app();
    await Promise.all([
      take(page, url, dark, 1200, 1000, ({ shot }) => shot(base + 'page', { x: 0, y: 0, width: 1200, height: 905 })),
      take(page, url, dark, 420, 900, ({ shot }) => shot(base + 'phone', { x: 0, y: 0, width: 420, height: 760 })),
    ]);
    if (name !== 'ridgeline') continue;
    await take(page, url, dark, 640, 1000, async ({ shot }) => {
      await shot(base + 'ask', '.ask');
    });
    await take(page, url, dark, 760, 1000, async ({ shot, evaluate }) => {
      await evaluate("[...document.querySelectorAll('[data-shipped]')].find(b => b.innerText.includes('one charge')).click()");
      await evaluate("document.querySelector('#box img').decode()");
      await evaluate('document.activeElement.blur()');
      await shot(base + 'open', await evaluate(`(() => {
        const a = document.querySelector('#box').getBoundingClientRect();
        const f = document.querySelector('#box figcaption').getBoundingClientRect();
        return { x: a.x, y: a.y, width: a.width, height: Math.ceil(f.bottom - a.y + 26) };
      })()`));
    });
  }
});

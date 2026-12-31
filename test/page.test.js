import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { demoFolders } from '../src/commands/demo.js';
import { saveConfig } from '../src/config.js';
import { serve } from '../src/server.js';
import { Watch } from '../src/watch.js';
import { chrome } from '../tools/look.js';
import { kangentic, room } from './help.js';

let browser, missing;
before(async () => {
  try { browser = await chrome(); }
  catch (e) { if (e.code !== 'NO_CHROME') throw e; missing = e.message; }
});
after(() => browser?.close());

async function site(t, withForms = false) {
  const dir = room(t), watch = new Watch();
  if (!withForms) saveConfig({ folders: demoFolders(dir) });
  const db = withForms && kangentic(dir).db; // No sending address.
  await watch.start();
  const server = await serve(watch, { port: 0 });
  t.after(() => {
    watch.stop();
    server.closeAllConnections();
    server.close();
    if (db) db.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const { projects } = await (await fetch(base + '/api/projects')).json();
  assert.ok(projects.length);
  return { base, projects, watch, db };
}

async function visit(url, width) {
  const p = await browser.open(url, { width });
  await p.until(`document.querySelector('#live') && !document.querySelector('#live').textContent.startsWith('Reading')`);
  assert.deepEqual(p.errors, []);
  assert.match(await p.eval(`document.querySelector('#live').textContent`), /^Up to date/);
  return p;
}

test('demo loads and its controls work without console errors', async t => {
  if (missing) return t.skip(missing);
  const { base, projects } = await site(t);
  const home = await visit(base + '/');
  assert.equal(await home.eval(`document.querySelectorAll('#projects li').length`), projects.length);
  await home.close();
  for (const { slug, done, total } of projects) {
    const page = await visit(base + '/p/' + slug);
    const click = selector => page.eval(`document.querySelector('${selector}')?.click()`);
    assert.equal(await page.eval(`document.querySelectorAll('#map button').length`), total);
    await click('button.waiting');
    await click('summary');
    if (done) {
      for (const filter of ['see', 'words', 'all']) await click(`[data-only="${filter}"]`);
      await click('.more');
      assert.equal(await page.eval(`document.querySelectorAll('[data-shipped]').length`), done);
      await click('[data-shipped]');
      assert.ok(await page.eval(`document.querySelector('dialog').open`));
      if (done > 1) {
        await click('[data-go="1"]');
        await page.key('ArrowLeft');
        assert.equal(await page.eval(`document.querySelector('#at').textContent`), `1 of ${done}`);
        await page.key('ArrowRight');
        assert.equal(await page.eval(`document.querySelector('#at').textContent`), `2 of ${done}`);
        await click('[data-go="-1"]');
      }
      await click('#close');
      await click('button.done');
      assert.ok(await page.eval(`document.querySelector('dialog').open`));
      await click('#close');
    }
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});

test('the score, map and gallery update without a reload', async t => {
  if (missing) return t.skip(missing);
  const { base, projects: [{ slug, done }], watch } = await site(t);
  const page = await visit(base + '/p/' + slug);
  await page.eval('window.samePage = true');
  const file = path.join(watch.state.get(slug).project.path, 'agenttales.json');
  const data = JSON.parse(fs.readFileSync(file));
  data.cards.push({ id: 'extra', title: 'One more result', state: 'done', finishedAt: new Date().toISOString() });
  fs.writeFileSync(file, JSON.stringify(data));
  await page.until(`document.querySelector('#score .slats').textContent === '${done + 1}' &&
    document.querySelector('#map [data-id="extra"]') && document.querySelector('.shipped')?.textContent.includes('One more result')`);
  assert.equal(await page.eval('window.samePage'), true);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('answer and feedback keep words, focus and caret through updates, and drafts through reload', async t => {
  if (missing) return t.skip(missing);
  const { base, db } = await site(t, true);
  const fields = await Promise.all(['t-4', 't-feedback'].map(async id => {
    const page = await visit(base + '/p/lamp-shop');
    const field = `document.getElementById('${id}')`, words = `"It's <b>mine</b>"\n${id}`;
    await page.eval(`${field}.focus()`);
    await page.type(words);
    await page.eval(`${field}.setSelectionRange(5, 5)`);
    return { page, field, words };
  }));
  async function change(n) {
    db.prepare('insert into tasks(id, display_id, title, swimlane_id, position) values(?,?,?, ?,?)')
      .run('extra' + n, n, 'Another lamp', 't', n);
    await Promise.all(fields.map(({ page }) => page.until(`!!document.querySelector('#map [data-id="${n}"]')`)));
  }
  await change(8);
  for (const { page, field, words } of fields) {
    assert.deepEqual(await page.eval(`[document.activeElement === ${field}, ${field}.selectionStart, ${field}.selectionEnd, ${field}.value]`),
      [true, 5, 5, words]);
    await page.eval(`${field}.blur()`);
  }
  await change(9);
  for (const { page, field, words } of fields) {
    assert.equal(await page.eval(field + '.value'), words);
    await page.eval('window.oldPage = true; location.reload()');
    await page.until(`!window.oldPage && !!${field}`);
    assert.equal(await page.eval(field + '.value'), words);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});

test('no sideways scrolling at 375, including the open dialog', async t => {
  if (missing) return t.skip(missing);
  for (const forms of [false, true]) {
    const { base, projects } = await site(t, forms);
    for (const route of ['/', ...projects.map(p => '/p/' + p.slug)]) {
      const page = await visit(base + route, 375);
      async function fits(root, width) {
        const { actual, available, outside } = await page.eval(`(() => {
          const el = ${root}, right = el.getBoundingClientRect().right;
          return { actual: el.scrollWidth, available: el.clientWidth,
            outside: [...el.querySelectorAll('*')].filter(x => x.getBoundingClientRect().right > right)
              .map(x => x.id || x.className || x.tagName).slice(0, 6) };
        })()`);
        assert.equal(actual, width ?? available, `${route} ${root}: ${actual}px, outside: ${outside}`);
      }
      await fits('document.documentElement', 375);
      if (await page.eval(`!!document.querySelector('[data-shipped]')`)) {
        await page.eval(`document.querySelector('[data-shipped]').click()`);
        assert.ok(await page.eval(`document.querySelector('dialog').open`));
        await fits(`document.querySelector('#body')`);
        await fits('document.documentElement', 375);
      }
      await page.close();
    }
  }
});

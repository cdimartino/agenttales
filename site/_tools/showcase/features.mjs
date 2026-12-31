import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cli } from '../../../test/help.js';
import { photograph, projects, root, take } from './board.mjs';

import { serveFiles } from './static.mjs';
import { film } from './film.mjs';
const both = async (page, url, width, action, height = 1200) => {
  for (const dark of [false, true]) await take(page, url, dark, width, height, action, 1.5);
};

const source = process.argv[2];
if (source === 'tour') await photograph('ridgeline', async ({ page, app, watch, db, repo }) => {
  const url = await app(), locked = await app({ readOnly: true });
  await both(page, locked, 580, ({ shot }) => shot('read-only', '.ask'));

  fs.copyFileSync(path.join(projects, 'ridgeline/pictures/maps-with-no-signal.png'), path.join(repo, 'area.png'));
  const saved = cli(['shipped', '1', '--say',
    'Pick an area and it downloads for the walk. If the download is cut off it carries on from where it stopped.',
    '--show', 'area.png=Choosing an area'], { cwd: repo });
  assert.equal(saved.out.trim(), 'Saved for Ridgeline, card 1: a description and 1 file.');
  await both(page, url, 650, async ({ shot, evaluate }) => {
    await evaluate(`document.querySelector('.c[data-id="1"]').click()`);
    await evaluate("document.querySelector('#box img').decode()");
    await shot('saved', '#box');
  }, 680);

  db.exec('alter table tasks rename column title to missing');
  const state = watch.state.get('ridgeline');
  watch.read(state);
  assert.match(state.problem, /tasks.title/);
  // A project look places the warning just below the header.
  await both(page, url, 600, async ({ shot, evaluate, until }) => {
    await until("document.querySelector('#live.bad')?.textContent.includes('tasks.title')");
    const height = await evaluate("Math.ceil(document.querySelector('#live').getBoundingClientRect().bottom + scrollY)");
    await shot('broken', { x: 0, y: 0, width: 600, height });
  });
});

const key = async (call, key, windowsVirtualKeyCode) => {
  for (const type of ['rawKeyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode });
};
const click = (evaluate, selector) => evaluate(`document.querySelector('${selector}').click()`);
const top = (width, height) => ({ x: 0, y: 0, width, height });

if (source === 'empty') await photograph('empty', async ({ page, app }) => {
  await both(page, await app(), 580, ({ shot }) => shot('empty', '.empty'));
});

if (source === 'demo') await photograph('demo', async ({ page, app, watch, dir }) => {
  const home = await app(), ridge = home + 'p/ridgeline';
  await both(page, home, 780, async ({ shot, evaluate, call }) => {
    await shot('projects', top(780, await evaluate("Math.ceil(document.querySelector('#projects').getBoundingClientRect().bottom)")));
    await evaluate("document.querySelector('input').focus()");
    await call('Input.insertText', { text: 'shop' });
    await evaluate('document.activeElement.blur()');
    await shot('find', '#projects');
  });
  await serveFiles(path.join(root, 'site/demo'), url =>
    both(page, url, 680, ({ shot }) => shot('browser-demo', top(680, 640))));
  await both(page, home + 'p/stockwell', 540, ({ shot }) => shot('sign-off', '.ask'));
  await both(page, home + 'p/switchover', 640, async ({ shot }) => {
    await shot('figures', 'header');
    await shot('progress', '#now');
  });
  await both(page, ridge, 740, async ({ shot, evaluate, call }) => {
    await shot('gallery', '#shipped-list', 72);
    await evaluate("document.querySelector('.c[data-id=\"11\"]').focus()");
    await shot('map', '#map');
    const range = await evaluate(`(() => {
      const y = Math.floor(document.querySelector('#next').getBoundingClientRect().top + scrollY);
      return { x: 0, y, width: innerWidth, height: Math.ceil(document.querySelector('#others').getBoundingClientRect().bottom + scrollY - y) };
    })()`);
    await shot('next', range);
    await evaluate("document.querySelector('[data-only=words]').focus()");
    await key(call, 'Tab', 9);
    await shot('focus', await evaluate(`(() => {
      const r = document.querySelector('[data-shipped]').getBoundingClientRect();
      if (!document.activeElement.matches('[data-shipped]:focus-visible')) throw Error('Missing focus');
      return {x:r.x-12,y:r.y+scrollY-12,width:r.width+24,height:r.height+24};
    })()`));
  });
  await both(page, ridge, 376, ({ shot }) => shot('screens', top(376, 600)));
  await film(page, ridge, 'results', async ({ frame, call, evaluate }) => {
    const map = '[data-shipped="2"]';
    await frame(map);
    await click(evaluate, map);
    await frame();
    for (const [name, code] of [['ArrowRight',39], ['ArrowRight',39], ['ArrowLeft',37], ['Escape',27]]) {
      await key(call, name, code);
      await frame();
    }
  });
  const project = path.join(dir, 'ridgeline');
  await film(page, ridge, 'live', async ({ frame, until }) => {
    const file = path.join(project, 'agenttales.json'), board = JSON.parse(fs.readFileSync(file));
    const card = board.cards.find(c => c.title === 'Voice directions');
    await frame();
    await frame('#now');
    Object.assign(card, { state: 'done', working: false, summary: 'Hear the next turn before you reach it. Tried on foot, but not on a bike.', finishedAt: '2026-12-29T15:55:00Z' });
    fs.writeFileSync(file, JSON.stringify(board));
    watch.read(watch.state.get('ridgeline'));
    await watch.ship();
    await until("document.querySelector('#score i')?.textContent === '9'");
    await frame('header');
    await frame('#shipped-list');
  });
  fs.renameSync(path.join(project, '.agenttales'), path.join(dir, 'look'));
  await both(page, ridge, 540, ({ shot }) => shot('look-made', '.invite'));
  fs.renameSync(path.join(dir, 'look'), path.join(project, '.agenttales'));
  assert.equal(cli(['remove', 'switchover']).code, 0);
  await watch.find();
  await both(page, home, 540, ({ shot }) => shot('not-shown', '#omitted'));
  assert.equal(cli(['add', 'switchover']).code, 0);
  fs.writeFileSync(path.join(dir, 'stockwell/agenttales.json'), '{');
  await watch.find();
  for (const s of watch.state.values()) watch.read(s);
  await both(page, home, 740, ({ shot }) => shot('failures', '.projects'));
});

if (source === 'guide') await photograph('demo', async ({ page, app, dir }) => {
  // This project's parent is the worktree. Keep Git discovery inside the demo.
  process.env.GIT_CEILING_DIRECTORIES = dir;
  const saved = cli(['shipped', '1', '--say', 'Maps work offline. Long walks are untried.',
    '--show', 'pictures/maps-with-no-signal.png=Choosing an area'], { cwd: path.join(dir, 'ridgeline') });
  assert.equal(saved.out.trim(), 'Saved for Ridgeline, card 1: a description and 1 file.');
  const url = await app();
  await both(page, url + 'p/ridgeline', 650, async ({ shot, evaluate }) => {
    await click(evaluate, '.c[data-id="1"]');
    await evaluate("document.querySelector('#box img').decode()");
    await shot('guide', '#box');
  }, 680);
});

if (source === 'answers') await photograph('answers', async ({ page, app, watch, db, calls }) => {
  const url = await app(), state = watch.state.get('ridgeline');
  const { collect } = await import('../../../src/shipped.js');
  await collect(state.project, state.board.cards.filter(c => c.state === 'done').slice(0, 3));
  await both(page, url, 560, async ({ shot, until, evaluate }) => {
    await until("document.querySelector('#looking')?.textContent.includes('3 of 8')");
    const y = await evaluate("document.querySelector('#shipped-list').getBoundingClientRect().top + scrollY");
    await shot('looking', { x: 0, y, width: 560, height: await evaluate("document.querySelector('#looking').getBoundingClientRect().bottom + scrollY") - y + 8 });
  });
  await watch.ship();
  await both(page, url, 1200, ({ shot }) => shot('ridgeline', top(1200, 905)), 1000);
  await both(page, url, 620, async ({ shot, evaluate }) => {
    await click(evaluate, '.c[data-id="15"]');
    assert.match(await evaluate("document.querySelector('#body').innerText"), /Pull request 27[\s\S]*picked automatically/);
    await shot('picked', '#box');
    await evaluate("new Promise(done => { const box = document.querySelector('#box'); box.addEventListener('close', () => done(true), {once:true}); box.close() })");
    await click(evaluate, '.c[data-id="1"]');
    await evaluate("document.querySelector('#box img').decode()");
    await shot('found', '#box');
  }, 684);
  await both(page, url, 540, async ({ shot, evaluate, call, until }) => {
    await click(evaluate, '.ask summary');
    await shot('question', '.ask');
    await evaluate("document.querySelector('.ask textarea').focus()");
    await call('Input.insertText', { text: 'Eight hours, with a reminder before it stops.' });
    await call('Page.reload');
    await until("document.querySelector('.ask textarea')?.defaultValue.startsWith('Eight hours')");
    await shot('draft', '.ask');
  });
  await both(page, url, 540, async ({ shot, evaluate, call, until }) => {
    if (!calls.length) {
      await evaluate("document.querySelector('#feedback textarea').focus()");
      await call('Input.insertText', { text: 'Could the map mark drinking water along the way?' });
      await click(evaluate, '#feedback button');
    }
    await until("document.querySelector('#feedback .receipt')?.innerText.includes('backlog')");
    await shot('feedback', '#feedback');
  });
  await film(page, url, 'answer', async ({ frame, evaluate, until }) => {
    await evaluate("document.querySelector('.choices button').focus({preventScroll:true})");
    await frame('.ask');
    await click(evaluate, '.choices button');
    await until("document.querySelector('.ask .receipt')?.innerText.includes('eight hours')");
    await frame('.ask');
    db.exec("update sessions set status='running' where task_id='c11'; insert into session_activity_intervals values('c11',null)");
    watch.read(state);
    await until("document.querySelector('#now').innerText.includes('Share where I am')");
    await frame('#now');
  });
  assert.deepEqual(calls.map(x => x.tool), ['create_task', 'resume_task']);
});

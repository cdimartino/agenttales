import { publish } from '../../tools/site.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { test } from 'node:test';
import { links } from '../../tools/links.js';
import http from 'node:http';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { browser, browserPaths, media } from './browser.js';
import { createHash } from 'node:crypto';
import * as showcase from './showcase/board.mjs';
import { names } from './showcase/board.mjs';
import { boards } from '../../src/boards/index.js';
import { cli } from '../../test/help.js';

const site = path.resolve(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(site, file), 'utf8');

test('prefer installed Chrome over a chromium launcher and keep explicit browser choices', () => {
  const env = { PATH: ['first','last'].join(path.delimiter) };
  const choices = browserPaths(env);
  const preferred = choices.indexOf(path.join('last','google-chrome'));
  assert.ok(preferred >= 0 && preferred < choices.indexOf(path.join('first','chromium')));
  assert.deepEqual(browserPaths({ CHROME: 'chosen' }), ['chosen']);
});

test('set motion independently of the host while keeping the requested theme', () => {
  assert.deepEqual(media(true, false), [
    { name: 'prefers-color-scheme', value: 'dark' },
    { name: 'prefers-reduced-motion', value: 'no-preference' },
  ]);
  assert.deepEqual(media(false, true), [
    { name: 'prefers-color-scheme', value: 'light' },
    { name: 'prefers-reduced-motion', value: 'reduce' },
  ]);
});

test('the open questions give people the S6 trials and how to try them', () => {
  const rows = read('../docs/open.md').split('\n').filter(line => line.startsWith('| S6 |'));
  assert.ok(rows.some(row => /Safari.*Zen.*\?\s*\|.*VoiceOver.*heading.*film.*Copy/i.test(row)), 'reading and controls');
  assert.ok(rows.some(row => /trackpad.*mouse.*\?.*flick.*light touch/i.test(row)), 'physical scrolling');
  assert.ok(rows.some(row => /ten seconds.*\?\s*\|.*show.*hide.*ask/i.test(row)), 'first impression');
});

const pages = fs.readdirSync(site).filter(f => f.endsWith('.html'));
const policy = "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'";

test('relative links, pictures, posters and fragments work under a folder', () => {
  assert.ok(pages.includes('index.html'));
  for (const file of pages) {
    const html = read(file);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const [, url] of html.matchAll(/ (?:src|srcset|poster|href)="([^"]*)"/g)) {
      if (url.startsWith('https://')) continue;
      assert.doesNotMatch(url, /^(?:\/|\.\.|\w+:)/);
      const [local, id] = url.split('#');
      const target = local.endsWith('/') ? local + 'index.html' : local || file;
      if (local) assert.ok(fs.statSync(path.join(site, target)).isFile(), url);
      if (id) assert.ok(read(target).includes(' id="' + id + '"'), url);
    }
  }
});

test('only local resources, with copy.js as the only script', () => {
  for (const file of pages) {
    const html = read(file);
    assert.ok(html.includes('http-equiv="Content-Security-Policy" content="' + policy + '"'));
    assert.doesNotMatch(html, / style=| on\w+=|<(?!a |link rel="canonical" )[^>]*(?:srcset|src|href|poster)="https?:|<script(?! defer src="copy.js"><\/script>)/i);
    for (const css of ['home.css','site.css']) assert.doesNotMatch(read(css), /@import|https?:/i);
  }
});

function layout(root = document.body) {
  const errors = [];
  const all = selector => [...document.querySelectorAll(selector)];
  if (document.documentElement.scrollWidth > innerWidth) errors.push('horizontal scroll');
  if (all('h1').length !== 1) errors.push('main heading');
  let level = 0;
  for (const h of all('h1,h2,h3,h4,h5,h6')) {
    if (+h.tagName[1] > level + 1) errors.push(h.innerText);
    level = +h.tagName[1];
  }
  for (const el of all('img,a,button,audio,video')) {
    if (el.matches('img[alt=""]') && el.closest('a,label')?.textContent.trim()) continue;
    if (!(el.alt || el.getAttribute('aria-label') || el.textContent.trim())) errors.push(el.outerHTML);
  }
  function channels(css) { return css.match(/[\d.]+/g).map(Number); }
  function background(el) {
    const [r,g,b,a = 1] = channels(getComputedStyle(el).backgroundColor);
    if (a === 1) return [r,g,b];
    const below = background(el.parentElement);
    return [r,g,b].map((v,i) => v * a + below[i] * (1-a));
  }
  function luminance(rgb) {
    const [r,g,b] = rgb.map(n => n / 255).map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
    return 0.2126*r + 0.7152*g + 0.0722*b;
  }
  let lowest = 21;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.textContent.trim() || !node.parentElement.getClientRects().length) continue;
    const style = getComputedStyle(node.parentElement);
    const a = luminance(channels(style.color)), b = luminance(background(node.parentElement));
    const ratio = (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
    lowest = Math.min(ratio, lowest);
    const large = parseFloat(style.fontSize) >= (+style.fontWeight >= 700 ? 18.67 : 24);
    if (ratio < (large ? 3 : 4.5)) errors.push(node.textContent + ' contrast ' + ratio);
  }
  return { errors, lowest };
}

const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml',
  webp: 'image/webp', mp4: 'video/mp4', wav: 'audio/wav' };
async function serverFor(t) {
  const requests = new Map();
  const server = http.createServer((req, res) => {
    const [, key, name] = /^\/folder\/([\w-]+)\/((?:pictures\/(?:show\/)?)?[\w-]+\.\w+)$/.exec(req.url) || [];
    if (!requests.has(key) || !fs.existsSync(path.join(site, name))) return res.writeHead(404).end();
    const data = fs.readFileSync(path.join(site, name));
    requests.get(key).push({ name, bytes: data.length });
    res.writeHead(200, { 'Content-Type': mime[name.split('.').pop()] }).end(data);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); });
  return key => {
    const files = [];
    requests.set(key, files);
    return { files, base: 'http://127.0.0.1:' + server.address().port + '/folder/' + key + '/' };
  };
}

const landing = read('index.html');
const help = cli(['--help']).out;
const plain = text => text.replace(/<[^>]+>/g, '');
test('the demo is in both menus and in its feature entry', () => {
  for (const file of pages) {
    const menu = read(file).split('</nav>')[0];
    assert.equal(menu.match(/<a href="demo\/">Demo<\/a>/g)?.length, 1, file);
  }
  assert.equal(landing.match(/href="demo\/"/g).length, 1);
  const features = read('features.html');
  assert.match(features, /href="#browser-demo" class="ready">Browser demo/);
  const entry = features.split('<article class="works" id="browser-demo">')[1]?.split('</article>')[0];
  assert.ok(entry?.includes('href="demo/"'));
});

test('the tour follows the card and the Node requirement matches the package', () => {
  const screens = [...landing.matchAll(/<(header|section|div|footer) [^>]*class="[^"]*\bscreen\b[^"]*"[^>]*>/g)];
  assert.deepEqual(screens.map(([tag, name]) => tag.match(/id="(\w+)"/)?.[1] || name),
    'header example shipped kinds waiting all agents fits questions footer'.split(' '));
  assert.match(landing.split('id="fits"')[1].split('id="questions"')[0], /id="boards"[\s\S]*id="private"/);
  assert.ok(landing.includes('<h1>What did your agents do last night?</h1>'));
  assert.match(read('copy.js'), /const RESISTANCE = 150;/);
  assert.ok(landing.includes('Node ' + JSON.parse(read('../package.json')).engines.node.slice(2) + ' or later'));
});

test('commands and flags are in the help', () => {
  for (const file of pages) {
    for (const [, code] of read(file).matchAll(/<code(?: [^>]*)?>([\s\S]*?)<\/code>/g)) {
      const line = plain(code).replace('agenttales/bin/agenttales.js', 'agenttales');
      const command = /\bagenttales (\w+)/.exec(line)?.[1];
      if (command) assert.ok(help.includes('agenttales ' + command + ' '), line);
      for (const flag of line.match(/--[a-z-]+/g) || []) assert.ok(help.includes(flag) || flag === '--help', flag);
    }
  }
});

test('the import and login commands have working examples in the directory', () => {
  const html = read('features.html');
  for (const command of ['import', 'login']) {
    const entry = html.split('<article class="works" id="' + command + '">')[1]?.split('</article>')[0];
    assert.ok(entry?.includes('<code>agenttales ' + command + ' '), command);
  }
});

test('board names and answer support agree with the readers', () => {
  const section = landing.split('id="boards"')[1].split('</section>')[0];
  const rows = [...section.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map(m => plain(m[0]));
  for (const board of boards) {
    const matches = rows.filter(row => row.includes(board.name));
    assert.equal(matches.length, 1, board.name);
    assert.equal(matches[0].includes('Answers'), !!board.canAnswer, board.name);
  }
});

test('captions, project figures and results agree with the showcase', () => {
  const projects = names.map(name => showcase.approved(name));
  assert.deepEqual(projects.map(p => p.cards.length), [14, 12, 12]);
  assert.equal(createHash('sha256').update(JSON.stringify(projects)).digest('hex'),
    '7b0c1e84879c916f55ec65f667d3085862626d5cff0c5c19cfcd8c1093564c9b', 'The approved page pictures would change');
  const cards = projects.flatMap(p => p.cards);
  const map = cards.find(c => c.title === 'Maps with no signal');
  assert.ok(landing.includes('<b>' + map.title + '</b> ' + map.summary.replace(' Hollin Pike takes 84 MB.', '')));
  assert.equal(landing.match(/<blockquote>(.*?)<\/blockquote>/)[1], cards.find(c => c.title === 'Subscriptions').summary);
  const numbers = ['zero','one','two','three','four','five','six','seven'];
  const done = c => c.state === 'done', active = c => c.state === 'doing' && !c.waiting;
  const descriptions = [...landing.matchAll(/alt="AgentTales showing (.*?)"/g)].map(m => m[1].toLowerCase());
  for (const [i, p] of projects.entries()) {
    assert.ok(descriptions[i].startsWith(p.name.toLowerCase()));
    assert.ok(descriptions[i].includes('. ' + numbers[p.cards.filter(done).length] + ' '));
    if (i) assert.ok(descriptions[i].includes('of its ' + (p.cards.length === 12 ? 'twelve' : p.cards.length)));
  }
  assert.ok(descriptions[0].includes(numbers[projects[0].cards.filter(active).length] + ' are being worked on, and one asks'));
  assert.equal(cards.filter(c => c.waiting).length, 1);
  assert.equal(cards.filter(done).length, 19);
  assert.ok(landing.includes('one thing needs you, ' + numbers[cards.filter(active).length] + ' are being worked on and nineteen are finished'));
  for (const [, file] of landing.matchAll(/src="pictures\/show\/([\w-]+\.(?:mp4|webp))"/g)) {
    if (/^(ridgeline|stockwell|switchover)-|^all\./.test(file)) continue;
    const source = file.replace(/\.webp$/, file.startsWith('following-') ? '.mp4' : '.png');
    assert.ok(cards.some(c => c.pictures?.some(p => p.file === 'pictures/' + source)), file);
  }
});

test('each feature has a cell, each group a picture and each working feature a named link', () => {
  const html = read('features.html');
  assert.match(landing, /href="features.html">Features<\/a>/);
  const groups = [...html.matchAll(/<section class="group"[^>]*>([\s\S]+?)<\/section>/g)];
  assert.ok(groups.length >= 8);
  for (const [, group] of groups) assert.match(group, /<img /);
  for (const state of ['works','coming']) {
    const entries = [...html.matchAll(new RegExp('<article class="' + state + '" id="([\\w-]+)"><h3>([^<]+)', 'g'))];
    assert.ok(entries.length);
    assert.equal(+plain(html.match(new RegExp('<span id="' + state + '">(.+?)</span>'))[1]), entries.length);
    for (const [, id, title] of entries) {
      const style = state === 'works' ? 'ready' : 'planned';
      assert.ok(html.includes('href="#' + id + '" class="' + style + '">' + title + '</a>'), title);
      assert.equal(title.includes('Coming'), state === 'coming');
    }
  }
});

async function keyboard({ call, evaluate, until }, file) {
  const controls = `[...document.querySelectorAll('a,button,video[controls],audio[controls],input,summary')]
    .filter(e => (!e.closest('details:not([open])') || e.matches('summary')) && !e.matches('input[type=radio]:not(:checked)'))`;
  const count = await evaluate(controls + '.length');
  let copies = 0;
  const press = async (key, windowsVirtualKeyCode) => {
    const enter = key === 'Enter';
    await call('Input.dispatchKeyEvent', { type: enter ? 'keyDown' : 'rawKeyDown', key, windowsVirtualKeyCode, text: enter ? '\r' : '' });
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode });
  };
  let previous = -1;
  for (let i = 0; i < count + 20; i++) {
    await press('Tab', 9);
    const { index, visible, ring, button, text } = await evaluate(`(() => {
      const e = document.activeElement, target = e.labels?.[0] || e;
      const r = target.getBoundingClientRect(), style = getComputedStyle(target);
      return { index: ${controls}.indexOf(e), text: e.outerHTML.slice(0,100),
        visible: r.bottom > 0 && r.top < innerHeight && r.right <= innerWidth && r.left >= 0,
        ring: parseFloat(style.outlineWidth) >= 3, button: e.matches('.command button') };
    })()`);
    if (index === previous && /<(audio|video)/.test(text)) continue; // native player controls
    assert.equal(index, previous + 1, file + ' Tab order at ' + text);
    assert.ok(visible && ring, JSON.stringify({ file, text, visible, ring }));
    if (button) {
      await press('Enter', 13);
      await until("document.activeElement.nextElementSibling.textContent === 'Copied'");
      assert.equal(await evaluate('window.copied'), 'npx github:' + new URL(links().github).pathname.slice(1) + ' demo');
      copies++;
    }
    previous = index;
    if (index === count - 1) break;
  }
  assert.equal(previous, count - 1);
  if (file === 'index.html') assert.equal(copies, 2);
}

test('site in Chrome', async t => {
  await browser(async page => {
    const request = await serverFor(t);
    await t.test('both demo commands fit on one line', async () => {
      for (const width of [1200,375,320]) await page(width, false, async ({ call, until, evaluate }) => {
        await call('Page.navigate', { url: request('wrap' + width).base + 'index.html' });
        await until("document.readyState === 'complete' && !!document.querySelector('[data-copy]')");
        assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-copy]')].map(code => {
          const range = document.createRange();
          range.selectNodeContents(code);
          return range.getClientRects().length;
        })`), [1,1], width + 'px');
      });
    });

    await t.test('layout, contrast and first load in both colour schemes', async t => {
      for (const file of pages) for (const dark of [false,true]) {
        for (const widths of [[1280,760],[375,320]]) await Promise.all(widths.map(width => page(width, dark, async ({ call, evaluate, until }) => {
          const key = file.split('.')[0] + '-' + width + (dark ? '-dark' : '');
          const { base, files } = request(key);
          await call('Page.navigate', { url: base + file });
          await until("document.readyState === 'complete' && !!document.body");
          await wait(250);
          const { errors, lowest } = await evaluate('(' + layout + ')()');
          assert.deepEqual(errors, [], key + ': ' + errors);
          const bytes = files.reduce((n, f) => n + f.bytes, 0);
          t.diagnostic(key + ' ' + bytes + ' B, minimum contrast ' + lowest.toFixed(2));
          assert.ok(bytes < 500000, JSON.stringify(files));
          assert.ok(!files.some(f => /\.(mp4|wav)$/.test(f.name)), 'Media fetched before play');
          for (const { name } of files) {
            const light = name.replace('-dark.webp', '.webp');
            if (light.endsWith('.webp') && fs.existsSync(path.join(site, light.replace('.webp', '-dark.webp'))))
              assert.equal(name !== light, dark, name);
          }
          if (await evaluate("!!document.querySelector('video[controls]')")) {
            await evaluate("document.querySelector('video').play()");
            assert.ok(files.some(f => f.name.endsWith('.mp4')));
          }
          await evaluate("document.documentElement.style.fontSize='200%'");
          assert.equal(await evaluate('document.documentElement.scrollWidth'), width);
        })));
      }
    });

    await t.test('Tab order, keyboard copy and accessible names', async t => {
      for (const file of pages) await page(1280, false, async view => {
        const { call, until, evaluate } = view;
        await call('Page.addScriptToEvaluateOnNewDocument', { source:
          "Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}}})" });
        await call('Page.navigate', { url: request(file.split('.')[0]).base + file });
        await until("document.readyState === 'complete' && !!document.querySelector('main')");
        const { nodes } = await call('Accessibility.getFullAXTree');
        for (const role of ['banner','navigation','main','contentinfo']) assert.ok(nodes.some(n => n.role.value === role), role);
        for (const node of nodes.filter(n => ['link','image','button','heading','Video','Audio'].includes(n.role.value)))
          assert.ok(node.name?.value, node.role.value);
        await keyboard(view, file);
        if (file === 'index.html') {
          await evaluate("navigator.clipboard.writeText = async () => { throw Error('denied'); }; document.querySelector('button').click()");
          assert.ok(await evaluate("document.querySelector('[role=status]').textContent.startsWith('Selected')"));
          assert.equal(await evaluate('getSelection().toString()'), await evaluate('window.copied'));
        }
      });
    });

    await t.test('pictures refused and scripts disabled leave all the words and no dead button', async t => {
      for (const file of pages) {
        const words = "document.body.innerText.replace(/\\s+/g,' ').replace(/ (Copy|Play|Pause) /g, ' ')";
        const get = (width, dark, off) => {
          return page(width, dark, async ({ call, evaluate, until }) => {
            if (off) {
              await call('Network.setBlockedURLs', { urls: ['*.webp','*.svg'] });
              await call('Emulation.setScriptExecutionDisabled', { value: true });
            }
            const key = file.split('.')[0] + width + dark + off;
            await call('Page.navigate', { url: request(key).base + file });
            await until("document.readyState === 'complete' && !!document.querySelector('main')");
            if (off) {
              assert.equal(await evaluate('document.querySelector("button")'), null);
              assert.equal(await evaluate('document.documentElement.scrollWidth'), width);
              assert.ok(await evaluate(`[...document.images].every(i => !i.naturalWidth && i.hasAttribute('alt'))`));
            }
            return evaluate(words);
          });
        };
        const text = await get(1280,false,false);
        for (const width of [320,1280]) await Promise.all([false,true].map(async dark => {
          assert.equal(await get(width,dark,true), text);
        }));
      }
    });
  }, t);
});

// The wheel helper groups events less than 160 ms apart, ignoring momentum
// for the first 600 ms of a move. Keep a real tail past that interval.
test('the landing page in Chrome', async t => {
  const request = await serverFor(t);
  await browser(async page => {
    let key = 0;
    function visit(run, { width = 1440, height = 900, dark = false, still = false } = {}) {
      return page(width, dark, async ({ call, evaluate, until }) => {
        assert.equal(await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches"), still);
        const { files, base } = request('tour' + ++key);
        await call('Page.navigate', { url: base + 'index.html' });
        await until("document.readyState === 'complete' && !!document.querySelector('.film button')");
        const wheel = (deltaY, timestamp) => call('Input.dispatchMouseEvent', { type: 'mouseWheel', timestamp, x: 400, y: 300, deltaX: 0, deltaY });
        await run({ call, evaluate, until, files, wheel });
      }, height, 1, still);
    }

    await t.test('ten full screens', () => visit(async ({ evaluate }) => {
      assert.deepEqual(await evaluate("[...document.querySelectorAll('.screen')].map(e => [e.offsetTop,e.offsetHeight])"),
        Array.from({ length: 10 }, (_, i) => [900*i,900]));
    }));

    for (const dark of [false, true]) await t.test('ten screens at the snap threshold, dark=' + dark, () =>
      visit(async ({ evaluate }) => {
        const heights = await evaluate(`[...document.querySelectorAll('.screen')].map(e => e.offsetHeight)`);
        assert.deepEqual(heights, Array(10).fill(640));
        const answers = await evaluate(`[...document.querySelectorAll('details')].map(d => {
          d.open = true;
          return document.querySelector('#questions').offsetHeight;
        })`);
        assert.deepEqual(answers, Array(7).fill(640));
      }, { width: 992, height: 640, dark }));

    await t.test('the result still fits with wider system lettering', () => visit(async ({ evaluate }) => {
      const height = await evaluate(`(() => {
        const part = document.querySelector('#shipped');
        part.style.letterSpacing = '0.06em';
        return part.offsetHeight;
      })()`);
      assert.equal(height, 640);
    }, { width: 992, height: 640 }));

    await t.test('a light touch nudges only the contents and settles back', () => visit(async ({ evaluate, wheel }) => {
      const top = "document.querySelector('.hero').getBoundingClientRect().top";
      const start = await evaluate(top);
      await wheel(100);
      const shift = start - await evaluate(top);
      assert.ok(shift > 0 && shift <= 34, 'nudge ' + shift);
      assert.equal(await evaluate("scrollY + document.querySelector('.screen').getBoundingClientRect().top"), 0);
      await wait(600);
      assert.equal(await evaluate('scrollY'), 0);
      assert.equal(await evaluate(top), start);
    }));

    await t.test('one push or sustained flick per screen in both directions', () => visit(async ({ evaluate, wheel, until }) => {
      await Promise.all([wheel(100), wheel(100)]);
      await until('scrollY === 900');
      await wait(650);
      // Preserve the gesture timing even when the test machine is busy.
      const start = Date.now();
      for (let i = 0; i < 25; i++) {
        await wheel(120 - 3*i, (start + i*35)/1000);
        await wait(30);
      }
      await wait(650);
      assert.equal(await evaluate('scrollY'), 1800, 'a flick must stop on the next screen');
      for (const direction of [1,-1]) {
        for (let step = 1; step <= 10; step++) {
          const target = direction > 0 ? Math.min(9, 2+step) : Math.max(0, 9-step);
          await wheel(200 * direction);
          await until('scrollY === ' + target * 900);
          await until('performance.now() > moving && performance.now() > last + 160');
        }
      }
    }));

    await t.test('a tall section scrolls to its bottom first', () => visit(async ({ evaluate, wheel, until }) => {
      const [top, bottom] = await evaluate(`(() => {
        const part = document.querySelector('#shipped');
        // Simulate extra content independently of font metrics and tour copy.
        part.style.minHeight = 'calc(100vh + 120px)';
        part.scrollIntoView();
        return [part.offsetTop, part.offsetTop + part.offsetHeight - innerHeight];
      })()`);
      assert.ok(bottom > top);
      await until('scrollY === ' + top);
      await wheel(200);
      await wait(700);
      assert.equal(await evaluate('scrollY'), bottom);
    }, { width: 1000, height: 640 }));

    await t.test('small windows scroll normally', () => visit(async ({ evaluate, wheel }) => {
      await wheel(100);
      await wait(300);
      assert.equal(await evaluate('scrollY'), 100);
    }, { width: 900 }));

    await t.test('all three examples have contrast and only the example changes colour', async t => {
      for (const dark of [false,true]) await visit(async ({ evaluate, until }) => {
        const colours = new Set();
        let outside;
        for (const id of ['ridgeline','stockwell','switchover']) {
          await evaluate(`document.querySelector('label[for=${id}]').click()`);
          await until(`document.querySelector('#${id}').checked && document.querySelector('.for-${id}').offsetWidth`);
          await evaluate("Promise.all(document.getAnimations().map(a => a.finished)).then(() => true)");
          const { lowest, errors } = await evaluate('(' + layout + ')(document.querySelector(".stage"))');
          assert.deepEqual(errors, [], id + ': ' + errors);
          t.diagnostic(id + (dark ? ' dark ' : ' light ') + lowest.toFixed(2));
          colours.add(await evaluate("getComputedStyle(document.querySelector('.stage')).backgroundColor"));
          const rest = await evaluate(`[...document.querySelectorAll('body,body *')].filter(e => !e.closest('.stage'))
            .map(e => getComputedStyle(e).backgroundColor)`);
          outside ??= rest;
          assert.deepEqual(rest, outside);
        }
        assert.equal(colours.size, 3);
      }, { dark });
    });

    await t.test('the ending has contrast over the contour map', async () => {
      // Keep all backgrounds (including the gradient mask) and hide just the ink.
      // Sample the pixels under each line in a blank context outside the site's CSP.
      await visit(async ({ call, evaluate }) => {
        const lines = await evaluate(`(() => {
          const end = document.querySelector('.end');
          end.scrollIntoView();
          return [...end.querySelectorAll('h2,p:not(.links),code,button,a')].flatMap(e => {
            const r = document.createRange();
            r.selectNodeContents(e);
            e.style.webkitTextFillColor = 'transparent';
            return [...r.getClientRects()].map(({x,y,width,height}) => ({
              x,y,width,height, colour: getComputedStyle(e).color, text: e.textContent
            }));
          });
        })()`);
        assert.ok(lines.length);
        const { data } = await call('Page.captureScreenshot');
        await page(1440, false, async blank => {
          const errors = await blank.evaluate(`(${mapContrast})('${data}', ${JSON.stringify(lines)})`);
          assert.deepEqual(errors, []);
        }, 900);
      });
    });

    await t.test('one question opens at a time', () => visit(async ({ evaluate }) => {
      const counts = await evaluate(`[...document.querySelectorAll('summary')].map(s => {
        if (!s.parentElement.open) s.click();
        return document.querySelectorAll('details[open]').length;
      })`);
      assert.ok(counts.length > 1 && counts.every(n => n === 1), counts.join(','));
    }));

    for (const still of [false,true]) await t.test(still ? 'reduced motion waits for Play and skips nudging' : 'film starts in view and respects Pause',
      () => visit(async ({ evaluate, until, files, wheel }) => {
        const video = "document.querySelector('video')", button = "document.querySelector('.film button')";
        await wait(200);
        assert.ok(!files.some(f => f.name.endsWith('.mp4')), 'film fetched before visible');
        if (still) {
          await wheel(100);
          assert.equal(await evaluate("getComputedStyle(document.querySelector('.hero')).translate"), 'none');
        }
        await evaluate(video + '.scrollIntoView()');
        await until(video + '.getBoundingClientRect().top < innerHeight');
        if (still) {
          await wait(300);
          assert.ok(await evaluate(video + '.paused'));
          await evaluate(button + '.click()');
        }
        await until(video + ".currentTime > 0 && " + button + ".textContent === 'Pause'");
        assert.ok(files.some(f => f.name.endsWith('.mp4')));
        await evaluate(button + '.click()');
        await until(video + ".paused && " + button + ".textContent === 'Play'");
        await evaluate('scrollTo(0,0)');
        await until('scrollY === 0');
        await wait(200);
        await evaluate(video + '.scrollIntoView()');
        await wait(350);
        assert.ok(await evaluate(video + '.paused'), 'Pause lost on return');
      }, { still }));
  }, t);
});

async function mapContrast(data, lines) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + data;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const l = Array.from({ length: 256 }, (_, i) => i <= 10 ? i/3294.6 : ((i/255 + .055)/1.055)**2.4);
  const light = (rgb,i) => .2126*l[rgb[i]] + .7152*l[rgb[i+1]] + .0722*l[rgb[i+2]] + .05;
  const errors = [];
  for (const { x,y,width,height,colour,text } of lines) {
    const pixels = ctx.getImageData(x,y,width,height).data;
    const ink = light(colour.match(/\d+/g), 0);
    let ratio = 21;
    for (let i = 0; i < pixels.length; i += 4) {
      const bg = light(pixels,i);
      ratio = Math.min(ratio, Math.max(ink,bg)/Math.min(ink,bg));
    }
    if (ratio < 4.5) errors.push(text + ' ' + ratio.toFixed(2));
  }
  return errors;
}

test('features share the tour styles and menu without scroll snapping', async t => {
  await browser(async page => {
    const request = await serverFor(t);
    await page(1440, false, async ({ call, evaluate, until }) => {
      await call('Page.navigate', { url: request('menu').base + 'features.html' });
      await until("document.readyState === 'complete' && !!document.querySelector('nav')");
      await t.test('shared styles first', async () => {
        assert.deepEqual(await evaluate("[...document.styleSheets].map(s => s.href.split('/').pop())"), ['home.css','site.css']);
      });
      await t.test('free scrolling', async () => {
        assert.equal(await evaluate('getComputedStyle(document.documentElement).scrollSnapType'), 'none');
      });
      await t.test('same links and brand', async () => {
        const menu = html => html.match(/<nav[\s\S]*?<\/nav>/)[0].replace(' aria-current="page"', '');
        assert.equal(menu(read('features.html')), menu(landing));
      });
    });
  }, t);
});

test('every published picture, film and sound has a place on the site', () => {
  const sources = [...pages, 'home.css', 'site.css'].map(read).join('\n');
  const used = new Set([...sources.matchAll(/pictures\/[\w./-]+/g)].map(m => m[0]));
  for (const file of fs.readdirSync(path.join(site, 'pictures'), { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const name = path.relative(site, path.join(file.parentPath, file.name)).split(path.sep).join('/');
    assert.ok(used.has(name), name);
  }
});

test('private text stops a photograph before it reaches disk', () => {
  for (const text of [showcase.root, os.homedir(), os.userInfo().username, '/private/tmp', 'build/scratch'])
    assert.throws(() => showcase.checkText('Run ' + text + '/agenttales'), /private text/);
  showcase.checkText('Run agenttales add ~/ridgeline');
});

const directory = read('features.html');
test('each working feature shares one example with at most two neighbours', () => {
  const entries = html => [...html.matchAll(/<article class="works" id="([\w-]+)">/g)].map(m => m[1]);
  const paired = [], missing = [];
  for (const [, row] of directory.matchAll(/<div class="pair">([\s\S]*?)(?=<div class="pair">|<\/section>)/g)) {
    const ids = entries(row);
    assert.ok(ids.length >= 1 && ids.length <= 3, ids.join());
    assert.equal(row.match(/class="example"/g)?.length, 1);
    if (!/<(?:img |video |audio |pre data-)/.test(row.split('<article')[0])) missing.push(...ids);
    paired.push(...ids);
  }
  assert.deepEqual(paired, entries(directory));
  assert.deepEqual(missing, []);
});

test('published examples repeat real command output', { skip: process.platform === 'win32' }, async () => {
  const { withOutput } = await import('./showcase/output.mjs');
  const fresh = await withOutput(directory);
  assert.equal(fresh, directory, 'Run node tools/take-pictures.js --output');
});

test('quoted examples are in the corresponding guide or card', () => {
  const quotes = [...directory.matchAll(/<pre data-quote="([^"]+)">([^]*?)<\/pre>/g)];
  assert.equal(quotes.length, 5);
  for (const [, file, text] of quotes) {
    const source = file.endsWith('.json') ? JSON.parse(read('../' + file)).cards.find(c => c.id === '11').waiting.detail
      : read('../' + file).replaceAll('`', '').replaceAll('\r\n', '\n');
    assert.ok(source.includes(text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')), file);
  }
});

test('lazy pictures reserve their real dimensions before Tab reaches them', () => {
  for (const [, file, w, h] of directory.matchAll(/<img loading="lazy" src="([^"]+)" width="(\d+)" height="(\d+)"/g)) {
    const data = fs.readFileSync(path.join(site, file));
    const frame = data.indexOf('VP8 ');
    assert.ok(frame > 0, file);
    assert.deepEqual([+w, +h], [data.readUInt16LE(frame + 14), data.readUInt16LE(frame + 16)], file);
  }
});

test('all help commands and flags have examples in the directory', () => {
  const code = [...directory.matchAll(/<code>([\s\S]+?)<\/code>/g)].map(m => plain(m[1]));
  const commands = [...help.matchAll(/^  (agenttales(?: [a-z-]+)*)/gm)].map(m => m[1]);
  const expected = [...commands, ...help.match(/--[a-z-]+/g)];
  assert.deepEqual(expected.filter(item => !code.some(c => c === item || c.startsWith(item + ' ') || c.endsWith(' ' + item))), []);
});

test('every guide and section leads to a working feature', () => {
  const guides = {
    README: ['list', ['Find your board', 'list'], ['Next steps', 'save']],
    'getting-started': ['open', ['Try three projects', 'open'], ['See your own project', 'add'],
      ['Hide a project or bring it back', 'hidden'], ['Remove your settings', 'login']],
    'a-look-for-your-project': ['look-made', ['Try a different look', 'look-commands']],
    'backlog-md': ['backlog', ['Before you reply', 'backlog']],
    beads: ['beads', ['Check before sending', 'beads']],
    github: ['github', ['Choose a repository', 'github'], ['Stop checking', 'add']],
    kangentic: ['kangentic', ['Answer a question', 'reply']],
    'start-at-login': ['login', ['Switch it on', 'login'], ['Switch it off', 'login']],
    'task-master': ['task-master', ['Find a blocked task', 'task-master']],
    'what-was-shipped': ['save', ['Save the result', 'save'], ['Ask your agent', 'skill']],
    'when-something-is-wrong': ['doctor', ['A project is missing', 'hidden'], ['The page won’t open', 'port'],
      ['There’s no answer box', 'lock'], ['Report a problem', 'report']],
    'your-own-file': ['file', ['Check both cards', 'file']],
  };
  const folder = path.join(site, '../docs/guide');
  assert.deepEqual(fs.readdirSync(folder, { recursive: true }).filter(n => n.endsWith('.md')).sort(),
    Object.keys(guides).map(n => n + '.md').sort());
  for (const [file, [id, ...sections]] of Object.entries(guides)) {
    const source = read('../docs/guide/' + file + '.md');
    assert.deepEqual([...source.matchAll(/^## (.+)$/gm)].map(m => m[1]), sections.map(([title]) => title), file);
    for (const key of [id, ...sections.map(([, feature]) => feature)])
      assert.ok(directory.includes('<article class="works" id="' + key + '">'), file + ' → ' + key);
  }
});

test('the capture list and published media match and every example is used', async () => {
  const { pictures } = await import('../../tools/take-pictures.js');
  const actual = [];
  for (const folder of ['site/pictures', 'docs/pictures']) {
    const dir = path.join(showcase.root, folder);
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (f.isFile()) actual.push(path.relative(showcase.root, path.join(f.parentPath, f.name)).split(path.sep).join('/'));
    }
  }
  assert.deepEqual(actual.sort(), [...pictures].sort());
  const docs = ['../README.md', ...fs.readdirSync(path.join(site, '../docs/guide')).filter(f => f.endsWith('.md'))
    .map(f => '../docs/guide/' + f)];
  for (const file of actual.filter(n => n.startsWith('docs/')))
    assert.ok(docs.some(doc => read(doc).includes('"' + path.relative(path.dirname(path.join(site, doc)), path.join(showcase.root, file)).split(path.sep).join('/') + '"')), file);
});

test('the menu example counts the same waiting cards as demo status', async t => {
  const { setUp } = await import('../../src/demo.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'menu-example-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ folders: setUp(dir) }));
  const { projects } = JSON.parse(cli(['status', '--json'], {
    env: { ...process.env, AGENTTALES_HOME: dir, KANGENTIC_DATA_DIR: path.join(dir, 'none') },
  }).out);
  const text = directory.match(/<pre data-menu>([^]*?)<\/pre>/)?.[1] || '';
  assert.ok(text.includes('"count": ' + projects.reduce((n, p) => n + p.waiting, 0)));
  for (const p of projects) assert.ok(text.includes('"name": "' + p.name + '"'), p.name);
});

test('both pages share a full URL, description, alternative and correctly sized PNGs', () => {
  for (const file of ['index.html', 'features.html']) {
    const html = read(file);
    const meta = name => html.match(new RegExp('<meta (?:property|name)="' + name + '"[^>]* content="([^"]+)"'))?.[1];
    assert.equal(meta('og:title'), html.match(/<title>(.+)<\/title>/)[1]);
    assert.equal(meta('og:description'), meta('description'));
    assert.equal(meta('og:type'), 'website');
    assert.equal(meta('og:url'), links().home + (file === 'index.html' ? '' : file));
    assert.equal(meta('og:image'), links().share);
    assert.equal(meta('og:image:width'), '1200');
    assert.equal(meta('og:image:height'), '630');
    assert.match(meta('og:image:alt') || '', /Ridgeline/);
    assert.equal(meta('twitter:card'), 'summary_large_image');
    assert.ok(html.includes('rel="apple-touch-icon" href="pictures/icon.png"'));
  }
  for (const [name, w, h] of [['share', 1200, 630], ['icon', 180, 180]]) {
    const image = fs.readFileSync(path.join(site, 'pictures', name + '.png'));
    assert.equal(image.readUInt32BE(0), 0x89504e47);
    assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [w, h]);
  }
});

test('the README and five illustrated guides describe their light and dark pictures', () => {
  for (const file of ['README.md', ...['getting-started', 'what-was-shipped', 'a-look-for-your-project',
    'kangentic', 'when-something-is-wrong'].map(n => 'docs/guide/' + n + '.md')]) {
    const html = read('../' + file);
    const light = html.match(/<img src="([^"]+\.webp)" alt="([^"]+)"/);
    assert.ok(light && light[2].length > 25, file);
    assert.ok(html.includes('srcset="' + light[1].replace('.webp', '-dark.webp') + '"'), file);
    for (const [, name] of html.matchAll(/(?:src|srcset)="([^"]+)"/g))
      assert.ok(fs.statSync(path.resolve(showcase.root, path.dirname(file), name)).isFile(), name);
  }
});

test('walk the published site from home to a demo project and back at both Pages paths', async t => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  t.after(() => fs.rmSync(out, { recursive: true }));
  publish(out);
  const files = new Set(fs.readdirSync(out, { recursive: true }).map(file => file.split(path.sep).join('/')));
  await browser(async page => {
    for (const prefix of ['/', '/agenttales/']) {
      const misses = [];
      const server = http.createServer((req, res) => {
        const url = req.url.split('?')[0];
        let file = url.slice(prefix.length);
        if (!file || file.endsWith('/')) file += 'index.html';
        if (!url.startsWith(prefix) || !files.has(file)) {
          misses.push(req.url);
          return res.writeHead(404).end();
        }
        const target = path.join(out, file);
        if (fs.statSync(target).isDirectory()) return res.writeHead(301, { Location: url + '/' }).end();
        res.writeHead(200, { 'Content-Type': mime[file.split('.').pop()] || 'application/octet-stream' })
          .end(fs.readFileSync(target));
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        const base = 'http://127.0.0.1:' + server.address().port + prefix;
        await page(1280, false, async ({ call, evaluate, until }) => {
          await call('Page.navigate', { url: base });
          for (const [file, selector] of [
            ['', 'nav a[href="features.html"]'], ['features.html', 'nav a[href$="demo/"]'],
            ['demo/', '.projects [data-slug="ridgeline"] a'], ['demo/ridgeline.html', '#demo a'],
          ]) {
            await until(`location.href === "${base + file}" && document.querySelector('${selector}') !== null`);
            await evaluate(`document.querySelector('${selector}').click()`);
          }
          await until(`location.href === "${base}" && document.readyState === 'complete'`);
        });
        assert.deepEqual(misses, []);
      } finally { server.close(); server.closeAllConnections(); }
    }
  }, t);
});

test('the answer capture identifies its local Kangentic stand-in before accepting replies', async t => {
  const calls = [];
  const server = await showcase.receiver(calls);
  t.after(() => server.close());
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/mcp', {
    method: 'POST', body: JSON.stringify({ method: 'initialize', id: 1 }),
  });
  assert.equal((await response.json()).result.serverInfo?.name, 'kangentic');
  assert.deepEqual(calls, []);
});

test('the tour explains file discovery and links to complete removal instructions', () => {
  const file = landing.split('Anything else</a>')[1].split('</dd>')[0];
  assert.ok(file.includes('agenttales.json') && file.includes('npx github:' + new URL(links().github).pathname.slice(1) + ' add'));
  const removal = landing.split('how do I remove it?')[1].split('</details>')[0];
  assert.ok(removal.includes('href="' + links().removal + '"'));
});

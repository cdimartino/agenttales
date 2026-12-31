import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { ready } from '../../tools/look.js';
import { browser } from './browser.js';

const root = path.resolve(import.meta.dirname, '../..');
const demo = path.join(root, 'site/demo');
const scratch = path.join(root, 'build/scratch');
const rebuild = 'Run node tools/build-demo.js and commit site/demo';
const files = dir => fs.readdirSync(dir, { recursive: true }).filter(f => fs.statSync(path.join(dir, f)).isFile()).sort();

function temp(t) {
  fs.mkdirSync(scratch, { recursive: true });
  const dir = fs.mkdtempSync(path.join(scratch, 'demo-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function build(cwd, ...args) {
  ready();
  return spawnSync(process.execPath, ['tools/build-demo.js', ...args], { cwd, encoding: 'utf8' });
}

test('the committed demo matches a fresh build', t => {
  const out = path.join(temp(t), 'demo');
  const result = build(root, '--out', out);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(files(demo), files(out), rebuild);
  for (const file of files(out)) {
    assert.ok(fs.readFileSync(path.join(out, file)).equals(fs.readFileSync(path.join(demo, file))), file + ': ' + rebuild);
  }
});

test('one command picks up page edits and refuses new absolute links', t => {
  const dir = temp(t);
  for (const name of ['web', 'src', 'examples', 'package.json', 'tools/build-demo.js', 'tools/links.js', 'links.json', 'site/demo/demo.js', 'site/demo/demo.css'])
    fs.cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
  const file = path.join(dir, 'web/next/next.js');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('To come', 'Still ahead'));
  const result = build(dir);
  assert.equal(result.status, 0, result.stderr);
  const copy = path.join(dir, 'site/demo/next/next.js');
  assert.match(fs.readFileSync(copy, 'utf8'), /Still ahead/);
  fs.appendFileSync(file, '\nconst bad = \'<a href="/p/x">x</a>\';');
  const refused = build(dir);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /next\/next\.js/);
  assert.match(fs.readFileSync(copy, 'utf8'), /Still ahead/);
});

test('the recording and page include no builder paths or outside addresses', () => {
  for (const name of files(demo)) {
    const text = fs.readFileSync(path.join(demo, name), 'utf8');
    for (const fragment of [os.homedir(), os.tmpdir(), scratch, 'file-', '/Users/', '/home/'])
      assert.ok(!text.includes(fragment), name + ' contains ' + fragment);
    if (name.endsWith('projects.js')) assert.ok(!text.includes(os.userInfo().username), name);
    // The original films contain an encoder credit with a URL, not a web link.
    if (name.endsWith('.mp4')) {
      const source = 'ridgeline/pictures/following-a-route.mp4';
      assert.ok(fs.readFileSync(path.join(demo, name)).equals(fs.readFileSync(path.join(root, 'examples', source))));
    }
    if (!/\.(js|css|html|svg)$/.test(name)) continue;
    const body = name.endsWith('.html') ? text.replace(/<head>[^]*?<\/head>/, head =>
      head.replace(/data-link="[\w-]+" (?:content|href)="[^"]*"/g, '')) : text;
    for (const [url] of body.matchAll(/https?:\/\/[^"'\s<>]+/g))
      assert.ok(url === 'http://www.w3.org/2000/svg' || url.startsWith('https://example.com/'), name + ' ' + url);
  }
});

const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', mp4: 'video/mp4', wav: 'audio/wav' };
const projects = { ridgeline: 'Ridgeline', stockwell: 'Stockwell', switchover: 'Switchover' };
const live = `document.querySelector('#live')?.textContent.startsWith('Up to date')`;

// Intentionally no redirects, fallbacks or range requests.
async function visitDemo(t, run) {
  await browser(async page => {
    const requests = [], allowed = new Set(files(demo).map(f => f.split(path.sep).join('/')));
    const prefix = '/some/folder/';
    const server = http.createServer((req, res) => {
      const url = req.url.split('?')[0], name = url.slice(prefix.length) || 'index.html';
      if (!url.startsWith(prefix) || !allowed.has(name) || req.method !== 'GET') {
        requests.push({ error: req.method + ' ' + req.url });
        return res.writeHead(404).end();
      }
      const data = fs.readFileSync(path.join(demo, name));
      requests.push({ name, bytes: data.length });
      res.writeHead(200, { 'Content-Type': types[name.split('.').pop()] }).end(data);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port + prefix;
    try {
      await run(async (file, check, width = 1280, dark = false, init = '') => page(width, dark, async view => {
        const { call, until } = view;
        if (init) await call('Page.addScriptToEvaluateOnNewDocument', { source: init });
        await call('Page.navigate', { url: base + file });
        await until(live);
        assert.equal(await view.evaluate("document.getElementById('made-up')"), null);
        await check({ ...view, base, requests });
      }));
      assert.deepEqual(requests.filter(r => r.error), []);
    } finally { server.close(); server.closeAllConnections(); }
  }, t);
}

test('the list and every project work under a folder at both widths in both schemes', async t => {
  await visitDemo(t, async open => {
    for (const dark of [false, true]) await Promise.all([375, 1280].map(width =>
      open('', async ({ evaluate, until, base }) => {
        const fits = async () => assert.equal(await evaluate('document.documentElement.scrollWidth'), width);
        await fits();
        assert.equal(await evaluate("document.querySelectorAll('.projects .sample').length"), 3);
        for (const [slug, name] of Object.entries(projects)) {
          await evaluate(`document.querySelector('.projects [data-slug="${slug}"] a').click()`);
          await until(`location.href === '${base}${slug}.html' && ${live}`);
          assert.equal(await evaluate("document.querySelector('h1').innerText"), name);
          assert.ok(await evaluate("document.body.classList.contains('dressed') && document.querySelectorAll('#others a').length === 2"));
          await fits();
          await evaluate("document.querySelector('#crumb a').click()");
          await until(`location.href === '${base}' && ${live}`);
        }
      }, width, dark)));
  });
});

const ridge = 'ridgeline.html';
const readRidge = "fetch('/api/projects/ridgeline').then(r => r.json())";
const state = 'JSON.parse(sessionStorage.getItem("at-demo"))';
const age = `(() => {
  const s = ${state};
  s.since -= 60000;
  s.start -= 60000;
  sessionStorage.setItem('at-demo', JSON.stringify(s));
})()`;

test('all eight moments preserve the sign-off and every combination of answers', async () => {
  const { story, values } = await import('../demo/projects.js');
  assert.equal(story.length, 8);
  for (const [i, moment] of story.entries()) {
    const questions = i === 7 ? ['11', '5'] : ['11'];
    assert.deepEqual(Object.keys(moment).sort(), i === 7 ? ['', '11', '11,5', '5'] : ['', '11']);
    for (const [answered, { pages }] of Object.entries(moment)) {
      const cards = slug => values[pages[slug].cards];
      assert.deepEqual(cards('ridgeline').filter(c => c.waiting).map(c => c.id).sort(),
        questions.filter(id => !answered.split(',').includes(id)));
      assert.ok(cards('stockwell').find(c => c.id === '13').waiting.act);
      assert.equal(cards('stockwell').find(c => c.id === '4').working, i >= 6);
      const stopped = cards('switchover').find(c => c.id === '13');
      assert.ok(stopped.state === 'doing' && !stopped.working && !stopped.waiting);
      const sounds = values[pages.ridgeline.shipped].find(c => c.id === '15').media;
      assert.deepEqual(sounds.map(m => m.kind), ['audio', 'audio']);
    }
  }
});

test('one step per read, across pages, until the last question, even with storage disabled', async t => {
  await visitDemo(t, async open => {
    await open(ridge, async ({ evaluate, until }) => {
      const next = () => evaluate(`${age}; ${readRidge}`);
      const first = await next();
      assert.equal(first.cards.find(c => c.id === '4').step, 'Review');
      assert.equal(first.done, 8);
      await evaluate("document.querySelector('#crumb a').click()");
      await until(`document.querySelector('.projects') && ${live}`);
      assert.equal(await evaluate(state + '.step'), 1);
      assert.equal((await next()).done, 9);
      assert.equal((await next()).cards.find(c => c.id === '5').step, 'Planning');
      const project = slug => evaluate(`${age}; fetch('/api/projects/${slug}').then(r => r.json())`);
      assert.equal((await project('stockwell')).done, 7);
      assert.equal((await project('switchover')).cards.find(c => c.id === '4').step, 'Watching');
      assert.equal((await next()).done, 10);
      const last = await next();
      assert.equal(last.cards.find(c => c.id === '5').waiting.choices.length, 3);
      await next();
      assert.equal(await evaluate(state + '.step'), 7);
    });
    await open(ridge, async ({ evaluate }) => {
      const data = await evaluate('Date.now = () => window.later; window.later = +new Date() + 60000; ' + readRidge);
      assert.equal(data.cards.find(c => c.id === '4').step, 'Review');
    }, 375, true, "Object.defineProperty(window, 'sessionStorage', {get(){throw Error('denied')}})");
  });
});

test('a new finished tile appears without reloading or getting ahead of today', async t => {
  await visitDemo(t, open => open(ridge, async ({ evaluate, until }) => {
    const started = await evaluate('performance.timeOrigin');
    const finished = "Number(document.querySelector('#score .slats').textContent)";
    assert.equal(await evaluate(finished), 8);
    await until("document.querySelector('#map [data-id=\"4\"]').ariaLabel.includes('Review')");
    await until(`${finished} === 9`);
    assert.equal(await evaluate('performance.timeOrigin'), started);
    assert.equal(await evaluate("document.querySelector('[data-shipped] b').innerText"), 'Voice directions');
    const data = await evaluate(readRidge), now = Date.now();
    assert.ok(now - Date.parse(data.last) < 60000);
    for (const [date] of JSON.stringify(data).matchAll(/\d{4}-\d\d-\d\dT[\d:.]+Z/g))
      assert.ok(Date.parse(date) <= now, date);
    t.diagnostic('First finish after ' + Math.round((now - started) / 1000) + ' seconds');
  }));
});

const shop = 'stockwell.html';
const later = `(() => {
  const s = ${state};
  for (const sent of s.sent) sent.at = new Date(Date.now() - 9000).toISOString();
  sessionStorage.setItem('at-demo', JSON.stringify(s));
})(); import('./app.js').then(m => m.tick())`;

test('choices, own words, sign-off messages and feedback explain the pretend delivery', async t => {
  await visitDemo(t, async open => {
    for (const [file, id, choice] of [[ridge, '11', true], [ridge, '11'], [shop, '13'], [ridge, 'feedback']]) {
      await open(file, async ({ evaluate, until }) => {
        const where = id === 'feedback' ? '#feedback' : '#ask-' + id;
        const ask = `document.querySelector('${where}')`;
        assert.match(await evaluate(ask + ".querySelector('.send small').innerText"), /Nothing will be sent/);
        if (choice) {
          assert.deepEqual(await evaluate("[...document.querySelectorAll('.choices button')].map(b => b.value)"),
            ['Stop after eight hours', 'Stop at midnight', 'Keep going until turned off']);
          await evaluate(ask + ".querySelector('.choices button').click()");
        } else await evaluate(`${ask}.querySelector('textarea').value = 'Try this'; ${ask}.querySelector('.send button').click()`);
        await until(ask + ".querySelector('.receipt')?.innerText");
        const text = await evaluate(ask + ".innerText");
        assert.ok(text.includes(choice ? 'Stop after eight hours' : 'Try this'), text);
        assert.match(text, /Nothing was sent, because this is a demo/);
        assert.match(text, id === 'feedback' ? /board’s backlog/ : /card’s agent/);
        await evaluate(later);
        assert.equal(await evaluate('!!' + ask), id !== '11');
        if (id === '11') assert.match(await evaluate("document.querySelector('#now').innerText"), /Share where I am/);
        if (id === '13') assert.ok(await evaluate("!!document.querySelector('#ask-13 .act')"));
      }, 375, false, 'crypto.randomUUID = undefined');
    }
    await open(ridge, async ({ evaluate, until }) => {
      for (let step = 1; step <= 7; step++) await evaluate(`${age}; import('./app.js').then(m => m.tick())`);
      for (const card of ['5', '11']) {
        await evaluate(`document.querySelector('#ask-${card} .choices button').click()`);
        await until(`!!document.querySelector('#ask-${card} .receipt')`);
        await evaluate(later);
        assert.equal(await evaluate(`document.querySelector('#ask-${card}')`), null);
      }
      assert.equal((await evaluate(readRidge)).waiting, 0);
      await evaluate("document.querySelector('#restart').click()");
      await until(`${live} && !!document.querySelector('.choices button')`);
      await evaluate(`sessionStorage.setItem('at:other:9','keep'); localStorage.setItem('at:ridgeline:11','"draft"');
        document.querySelector('.choices button').click()`);
      await until("!!document.querySelector('.receipt')");
      await evaluate("document.querySelector('#restart').click()");
      await until(`${live} && !!document.querySelector('.choices button')`);
      assert.equal(await evaluate(state + '.sent.length'), 0);
      assert.equal(await evaluate("localStorage.getItem('at:ridgeline:11')"), null);
      assert.equal(await evaluate("sessionStorage.getItem('at:other:9')"), 'keep');
    });
  });
});

test('repeating a press returns one receipt with the fields of Answers.page', async t => {
  const { Answers } = await import('../../src/answers.js');
  const home = process.env.AGENTTALES_HOME;
  process.env.AGENTTALES_HOME = temp(t);
  const answers = new Answers({ state: new Map() }, 0, false);
  if (home === undefined) delete process.env.AGENTTALES_HOME;
  else process.env.AGENTTALES_HOME = home;
  answers.sent.push({ project: 'ridgeline' });
  const fields = Object.keys(answers.page('ridgeline').sent[0]).sort();
  await visitDemo(t, open => open(ridge, async ({ evaluate }) => {
    const post = `fetch('/api/answer', { method:'POST', body:JSON.stringify({
      project:'ridgeline', card:'11', once:'same', text:'Keep going until turned off', question:document.querySelector('form').dataset.question
    }) }).then(r => r.json())`;
    const reply = await evaluate(post);
    assert.equal(reply.state, 'sent');
    assert.deepEqual(await evaluate(post), reply);
    const { answers } = await evaluate(readRidge);
    assert.equal(answers.sent.length, 1);
    assert.deepEqual(Object.keys(answers.sent[0]).sort(), fields);
    assert.ok(Number.isFinite(Date.parse(answers.sent[0].at)));
  }));
});

test('made-up links, filters, gallery, media and controls keep every request in the folder', async t => {
  await visitDemo(t, async open => {
    await open(shop, async ({ evaluate }) => {
      // Stop even a broken build before the browser could follow the link.
      const stopped = await evaluate(`(() => {
        let stopped;
        window.addEventListener('click', e => { stopped = e.defaultPrevented; e.preventDefault(); }, {once:true});
        document.querySelector('.act a').click();
        return stopped;
      })()`);
      assert.equal(stopped, true);
      assert.match(await evaluate("document.querySelector('#demo').innerText"), /link is made up/);
      assert.ok(await evaluate("fetch('/outside').then(() => false, e => e instanceof TypeError)"));
    });
    await open('', async ({ evaluate }) => {
      await evaluate(`document.querySelectorAll('[data-sort]').forEach(b => b.click());
        const input = document.querySelector('#board-tools input'); input.value = 'missing';
        input.dispatchEvent(new Event('input')); document.querySelector('.reset').click()`);
    });
    for (const slug of Object.keys(projects)) await open(slug + '.html', async ({ evaluate, base, call }) => {
      for (const type of ['rawKeyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Tab', windowsVirtualKeyCode: 9 });
      const urls = await evaluate(`(async () => {
        const all = s => [...document.querySelectorAll(s)];
        for (const button of all('summary,#stop-motion,[data-only],#map button.waiting')) button.click();
        document.querySelector('[data-only=all]')?.click();
        const urls = [];
        for (const button of all('#map button.done')) {
          button.click();
          const box = document.querySelector('#box');
          if (!box.open) throw Error(button.ariaLabel);
          urls.push(...all('#box a').map(a => a.href));
          for (const img of all('#box img')) await img.decode();
          for (const media of all('#box audio, #box video')) {
            media.muted = true;
            await media.play();
            media.pause();
          }
          const closed = new Promise(resolve => box.addEventListener('close', resolve, { once: true }));
          document.querySelector('#close').click();
          await closed;
        }
        document.querySelector('[data-shipped]').click();
        document.querySelector('[data-go="1"]').click();
        document.querySelector('[data-go="-1"]').click();
        document.querySelector('#close').click();
        return urls.concat(performance.getEntriesByType('resource').map(r => r.name));
      })()`);
      for (const url of urls) assert.ok(url.startsWith(base), url);
    });
  });
});

test('the sticky notice is legible, keyboard reachable and clears linked questions', async t => {
  const { ratio } = await import('../../web/looks/colour.js');
  await visitDemo(t, async open => {
    for (const file of ['', ...Object.keys(projects).map(slug => slug + '.html')]) {
      await Promise.all([375, 1280].map(width => open(file, async ({ call, evaluate }) => {
        const notice = await evaluate(`(() => {
          const bar = document.querySelector('#demo'), bg = getComputedStyle(bar).backgroundColor;
          const rgb = color => color.match(/[0-9]+/g).map(Number);
          const controls = [...bar.querySelectorAll('#demo-note,button,a')];
          return { text: bar.innerText, height: bar.offsetHeight, colors: controls.map(el => {
            const style = getComputedStyle(el);
            return [rgb(style.color), rgb(style.backgroundColor === 'rgba(0, 0, 0, 0)' ? bg : style.backgroundColor)];
          }), targets: controls.slice(1).map(e => Math.min(e.offsetHeight, e.offsetWidth)) };
        })()`);
        assert.match(notice.text, /made-up projects/i);
        assert.match(notice.text, /nothing/i);
        assert.ok(notice.height <= 64, JSON.stringify(notice));
        if (width === 375) {
          const height = await evaluate(`(() => {
            const bar = document.querySelector('#demo');
            bar.style.letterSpacing = '0.06em';
            return bar.offsetHeight;
          })()`);
          assert.ok(height <= 64, 'wide lettering: ' + height);
        }
        assert.equal(notice.targets.length, 2);
        assert.ok(notice.targets.every(size => size >= 44));
        for (const [fg, bg] of notice.colors) assert.ok(ratio(fg, bg) >= 4.5);
        for (const control of ['button', 'a']) {
          for (const type of ['rawKeyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Tab', windowsVirtualKeyCode: 9 });
          assert.ok(await evaluate(`document.activeElement.matches('#demo ${control}:focus-visible')`));
        }
      }, width, width === 375)));
    }
    for (const width of [375, 1280]) await open(ridge + '#ask-11', async ({ evaluate }) => {
      const [top, bottom, question] = await evaluate(`(() => {
        const bar = document.querySelector('#demo').getBoundingClientRect();
        return [bar.top, bar.bottom, document.querySelector('#ask-11').getBoundingClientRect().top];
      })()`);
      assert.equal(top, 0);
      assert.ok(question >= bottom && question < 400, JSON.stringify({ width, bottom, question }));
    }, width);
  });
});

test('first load fits 500 KB for the list and 750 KB for a project, film included', async t => {
  await visitDemo(t, async open => {
    let start = 0;
    for (const file of ['', ...Object.keys(projects).map(slug => slug + '.html')]) {
      await open(file, async ({ evaluate, requests }) => {
        await evaluate(`Promise.all([...document.querySelectorAll('video')].map(v =>
          v.readyState ? true : new Promise(resolve => v.onloadedmetadata = () => resolve(true))))`);
        await wait(250);
        const loaded = requests.slice(start);
        start = requests.length;
        const bytes = loaded.reduce((sum, r) => sum + r.bytes, 0);
        t.diagnostic((file || 'list') + ' ' + bytes + ' bytes');
        assert.equal(loaded.some(r => r.name.endsWith('.mp4')), file === ridge);
        assert.ok(bytes < (file ? 750000 : 500000), JSON.stringify(loaded));
      });
    }
  });
});

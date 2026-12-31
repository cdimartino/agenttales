import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { Canvas, png } from './draw.js';
import { saveConfig, writeJson } from '../src/config.js';
import { serve } from '../src/server.js';
import { choose, collect, delivered, keep, load, looking, save } from '../src/shipped.js';
import { shrink, resize, jpeg, picture } from '../src/small.js';
import { Watch } from '../src/watch.js';
import { chrome } from '../tools/look.js';
import { judge, fingerprints, localLfs } from '../tools/measure-pictures.js';
import { PNG, ago, kangentic, room } from './help.js';

test('nearest pairs first, each piece and pick counts only once', () => {
  const film = sec => ({ kind: 'video', sec });
  const picks = [film(1.1), film(1), film(1)];
  const pieces = [film(1), film(1.19), film(2)];
  assert.deepEqual(judge(picks, pieces, 8), { right: 2, wrong: 1, missed: 1 });
});

async function browserFor(t) {
  try {
    const browser = await chrome();
    t.after(() => browser.close());
    return browser;
  } catch (e) {
    if (e.code !== 'NO_CHROME') throw e;
    t.skip(e.message);
  }
}

test('a re-encoded picture matches, another colour does not', async t => {
  const dir = room(t), browser = await browserFor(t);
  if (!browser) return;
  const tab = await browser.open('about:blank');
  const files = [];
  for (const [colour, type] of [['#ad4321','image/png'], ['#ad4321','image/jpeg'], ['#bc562a','image/jpeg']]) {
    const data = await tab.eval(`(() => {
      const c = document.createElement('canvas'), ctx = c.getContext('2d');
      ctx.fillStyle = '${colour}'; ctx.fillRect(0, 0, 300, 150);
      return c.toDataURL('${type}').split(',')[1];
    })()`);
    const full = path.join(dir, String(files.length));
    fs.writeFileSync(full, Buffer.from(data, 'base64'));
    files.push({ full, type });
  }
  const [a,b,c] = await fingerprints(browser, files);
  assert.equal(judge([a], [b], 8).right, 1);
  assert.equal(judge([a], [c], 8).right, 0);
});

function sample(type, depth, row, { w = 1, h = 1, animated = false } = {}) {
  const chunk = (name, data = []) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length);
    b.write(name, 4);
    b.set(data, 8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4, -4)), b.length - 4);
    return b;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w);
  header.writeUInt32BE(h, 4);
  header.set([depth, type], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    ...(animated ? [chunk('acTL', Buffer.alloc(8))] : []),
    ...(type === 3 ? [chunk('PLTE', [0,0,0,11,22,33])] : []),
    chunk('IDAT', zlib.deflateSync(Buffer.from(row))), chunk('IEND')]);
}

test('PNG samples, palette, grey, alpha and sixteen-bit colour', () => {
  const read = (...args) => [...shrink(sample(...args), 100).rgb];
  for (const d of [1, 2, 4, 8]) {
    assert.deepEqual(read(3, d, [0, 1 << (8-d)]), [11,22,33]);
    assert.deepEqual(read(0, d, [0,255]), [255,255,255]);
  }
  assert.deepEqual(read(2, 16, [0,12,0,23,0,34,0]), [12,23,34]);
  assert.deepEqual(read(4, 8, [0,42,255]), [42,42,42]);
  assert.deepEqual(read(6, 8, [0,1,2,3,0]), [255,255,255]);
});

// Include cold worker startup and the final recovery job in one bounded wait.
test('a malformed or huge PNG cannot exhaust the worker or stop the next job', { timeout: 10000 }, async () => {
  const good = sample(2, 8, [0,12,23,34]);
  for (const b of [sample(2,8,[0],{w:60000,h:60000}), sample(2,8,Buffer.alloc(5e6)),
    sample(2,8,[0,12,23,34],{ animated:true }), sample(7,8,[0]), good.subarray(0,-2)]) {
    assert.equal(await picture(b), null);
  }
  assert.equal((await picture(good)).look.ratio, 1);
});

test('Chrome reads the JPEG, even noise, and agrees on colours', async t => {
  const d = room(t), browser = await browserFor(t);
  if (!browser) return;
  const wide = { w: 511, h: 319, rgb: randomBytes(511 * 319 * 3) };
  const solid = resize(shrink(sample(2, 8, [0,12,23,134]), 1), 97, 81);
  const looks = await fingerprints(browser, [solid, wide].map((pixels, i) => {
    const full = path.join(d, i + '.jpg');
    fs.writeFileSync(full, jpeg(pixels, 80));
    return { full, type: 'image/jpeg' };
  }));
  assert.ok(looks[1]);
  assert.ok(looks[0].rgb.every((v, i) => Math.abs(v - solid.rgb[i]) < 6));
});

const done = (id, files = [], commits, age = 90000) => ({
  id, state: 'done', finishedAt: ago(age), evidence: { files, commits }
});
function attachment(dir, name, bytes, title) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, bytes);
  return { file, title };
}

test('stacked commits belong to the first finished card even after a restart', async t => {
  const { repo, git, db } = kangentic(room(t));
  db.close();
  const project = { key: 'lamp', path: repo };
  const from = git('rev-parse', 'HEAD~1'), to = git('rev-parse', 'HEAD');
  const first = done('1', [], { from, to }, 100000);
  await collect(project, [first]);
  attachment(repo, 'shade.png', PNG(700, 500));
  git('add', 'shade.png');
  git('commit', '-qm', 'shade');
  const second = done('2', [], { from, to: git('rev-parse', 'HEAD') });
  await collect(project, [second, first]);
  assert.deepEqual(load(project.key)[2].media.map(m => m.title), ['Shade']);
  assert.equal(load(project.key)[1].media.length, 1);
});

test('same attachment on two cards belongs to the earlier one, links stay out', async t => {
  const d = room(t), a = attachment(d, 'first.png', PNG(700,500)), b = attachment(d, 'next.png', PNG(700,500));
  const files = [b];
  if (process.platform !== 'win32') {
    const file = path.join(d, 'link.png');
    fs.symlinkSync(attachment(d, 'other.png', PNG(800,600)).file, file);
    files.push({ file });
  }
  await collect({ key:'lamp' }, [done('2', files), done('1', [a], null, 100000)]);
  assert.equal(load('lamp')[1].media.length, 1);
  assert.equal(load('lamp')[2].media.length, 0);
});

test('local LFS objects only, without running Git filters', async t => {
  const { repo, git, db } = kangentic(room(t));
  db.close();
  const from = git('rev-parse', 'HEAD');
  const bytes = PNG(710,510), id = createHash('sha256').update(bytes).digest('hex');
  const dir = path.join(repo,'.git/lfs/objects',id.slice(0,2),id.slice(2,4));
  fs.mkdirSync(dir, { recursive:true });
  fs.writeFileSync(path.join(dir,id), bytes);
  for (const [name, hash] of [['here.png', id], ['away.png', 'a'.repeat(64)]]) {
    attachment(repo, name, `version https://git-lfs.github.com/spec/v1\noid sha256:${hash}\nsize ${bytes.length}\n`);
  }
  attachment(repo,'.gitattributes','*.png filter=sentinel\n');
  git('add','.');
  git('commit','-qm','pointers');
  git('config','filter.sentinel.smudge','echo ran > marker; cat');
  await collect({ key:'lamp', path:repo }, [done('1', [], { from, to:git('rev-parse','HEAD') })]);
  assert.ok(!fs.existsSync(path.join(repo,'marker')));
  assert.deepEqual(load('lamp')[1].media.map(m => m.w), [710]);
});

test('pictures with titles keep their order and exclude guesses', async t => {
  const d = room(t);
  const files = [attachment(d,'first.png',PNG(640,480),'North'), attachment(d,'maybe.png',PNG(900,600)),
    attachment(d,'last.png',PNG(641,480),'South')];
  await collect({key:'lamp'}, [done('1',files)]);
  assert.deepEqual(load('lamp')[1].media.map(m => m.title), ['North','South']);
});

test('one subject, recent first, no look-alikes, late phone and flat frames go last', async () => {
  const make = (name, hours, colour, w = 700, spread = 80) => ({
    name, at: (24 - hours)*36e5, w, h:500,
    look: { ratio:w/500, edges:[true,false], rgb:[colour,colour,colour], spread }
  });
  const phone = make('phone.png', .1, 12, 300);
  const wide = make('lamp-final.png', 0, 60);
  const view = make('back.png', 1, 180);
  const flat = make('blank.png', .5, 210, 700, 0);
  const shots = [make('task-12-lamp-v2.png', 2, 18), make('lamp-640x400-review.png', 1, 22),
    make('yesterday.png', 24, 140), flat, phone, wide, make('other.png', .1, 62), view];
  assert.deepEqual(choose(shots), [wide,view,flat]);
  assert.deepEqual(choose([phone]), [phone]);
});

async function site(t, watch = new Watch()) {
  const s = await serve(watch, { port: 0, readOnly: true });
  t.after(() => { s.closeAllConnections(); s.close(); });
  return 'http://127.0.0.1:' + s.address().port;
}

function landscape() {
  const canvas = new Canvas(900, 540);
  canvas.p.set(randomBytes(canvas.p.length));
  return png(canvas);
}

test('small gallery, larger view and unchanged original with no local path on the page', async t => {
  const d = room(t), bytes = landscape(), project = { key: 'lamp' };
  const image = attachment(d, 'room.png', bytes), cards = [done('1',[image])];
  await collect(project, cards);
  const base = await site(t), page = () => delivered(project, cards)[0].media[0];
  const { small, src, full } = page();
  assert.ok(small && full && src !== small && full !== src);
  assert.deepEqual(Object.keys(page()).sort(), ['full','h','kind','small','src','title','w']);
  assert.ok(!JSON.stringify(page()).includes(d));
  const get = async url => Buffer.from(await (await fetch(base + url)).arrayBuffer());
  assert.ok((await get(small)).length < (await get(src)).length);
  assert.ok((await get(src)).length < bytes.length);
  assert.ok((await get(full)).equals(bytes));
  fs.unlinkSync(image.file);
  assert.equal((await fetch(base + full)).status, 404);
  assert.equal(page().full, undefined);
  assert.equal((await fetch(base + page().src)).status, 200);
});

test('large films stay in place, serve ranges and disappear on change or substitution', async t => {
  const d = room(t), bytes = Buffer.alloc(600000, 7), project = {key:'lamp'};
  const film = attachment(d,'lake.mp4',bytes), cards = [done('1',[film])];
  const time = 1700000000;
  fs.utimesSync(film.file,time,time);
  await collect(project, cards);
  const base = await site(t), page = () => delivered(project,cards)[0].media;
  const url = base + page()[0].src;
  const part = await fetch(url,{headers:{ Range:'bytes=7-11' }});
  assert.equal(part.status,206);
  assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], [7,7,7,7,7]);
  assert.deepEqual(fs.readdirSync(path.join(d,'home/shipped/lamp')),['shipped.json']);
  const gone = async () => {
    assert.equal((await fetch(url)).status,404);
    assert.deepEqual(page(),[]);
  };
  fs.utimesSync(film.file,time+1,time+1);
  await gone();
  fs.appendFileSync(film.file,'x');
  fs.utimesSync(film.file,time,time);
  await gone();
  fs.unlinkSync(film.file);
  await gone();
  if (process.platform !== 'win32') {
    const other = attachment(d,'other.mp4',bytes);
    fs.utimesSync(other.file,time,time);
    fs.symlinkSync(other.file,film.file);
    await gone();
  }
});

test('eight simultaneous programs keep every save and recover a stale lock', async t => {
  const d = room(t), dir = path.join(d, 'home/shipped/lamp');
  fs.mkdirSync(dir, {recursive:true});
  const lock = path.join(dir, 'shipped.json.lock');
  fs.writeFileSync(lock, '');
  fs.utimesSync(lock, 1, 1);
  const run = promisify(execFile);
  const module = new URL('../src/shipped.js', import.meta.url).href;
  await Promise.all(Array.from({length:8}, (_, i) => run(process.execPath, ['--input-type=module','-e',
    `import {save} from ${JSON.stringify(module)};
     for (let n=0;n<10;n++) save('lamp', String(${i}*10+n), { text:'A'.repeat(1000), media:[] });`])));
  assert.equal(Object.keys(load('lamp')).length,80);
  assert.equal(fs.existsSync(lock),false);
});

test('a manual save during a search wins without repair', async t => {
  const d = room(t), project = {key:'lamp'};
  const search = collect(project,[done('1',[attachment(d,'lamp.png',PNG(800,600))])]);
  const chosen = {text:'Mine', media:[], at:ago(1)};
  save(project.key,'1',chosen);
  await search;
  assert.deepEqual(load(project.key)[1],chosen);
});

test('refresh only old guesses, keep unavailable work, shared copies and saved choices', async t => {
  const d = room(t), project = {key:'lamp'}, dir = path.join(d,'home/shipped/lamp');
  const previous = id => keep('lamp',id,'old.png',PNG(640,480),'Old');
  const shared = previous('shared'), old = previous('1');
  save('lamp','1',{auto:true,media:[old,shared]});
  save('lamp','2',{auto:true,media:[previous('2')],at:ago(60)});
  save('lamp','3',{auto:true,media:[shared],import:'chosen'});
  save('lamp','4',{auto:true,media:[previous('4')]});
  save('lamp','5',{auto:false,media:[previous('5')]});
  const before = load('lamp');
  const cards = ['1','2','3','4','5'].map(id => done(id, [id === '4' ? {file:path.join(d,'gone.png')} :
    attachment(d,id + '.png', PNG(800+Number(id),600))]));
  await collect(project,cards);
  const after = load('lamp');
  assert.equal(after[1].media[0].w,801);
  assert.equal(after[1].rules,2);
  assert.equal(fs.existsSync(path.join(dir,old.file)),false);
  for (const id of ['2','3','4','5']) {
    assert.deepEqual(after[id],id === '4' ? {...before[id],rules:2} : before[id]);
    assert.ok(fs.existsSync(path.join(dir,after[id].media[0].file)));
  }
  assert.equal(await collect(project,cards),0);
});

test('a shared file given to an earlier card no longer counts as missing on refresh', async t => {
  const d = room(t), shot = attachment(d, 'pond.png', PNG(900,600));
  const media = [keep('pond','2','copy.png',PNG(900,600))];
  save('pond','2',{auto:true,media});
  await collect({key:'pond'}, [done('1',[shot],null,100000),done('2',[shot])]);
  assert.deepEqual(load('pond')[2].media,[]);
});

async function gallery(t, count) {
  const d = room(t), cards = Array.from({length:count}, (_,i) => ({
    id:String(i), title:'Boat ' + i, state:'done', finishedAt:ago(i+90000), summary:'A sail for each boat.'
  }));
  writeJson(path.join(d, 'agenttales.json'), { name:'Boats', cards });
  saveConfig({folders:[d]});
  const watch = new Watch();
  await watch.find();
  const state = watch.state.get('boats');
  watch.read(state);
  const base = await site(t,watch);
  return { url:base + '/p/boats', project:state.project, cards:state.board.cards };
}

test('progress counts up without redrawing, then disappears with focus on the same card', async t => {
  const browser = await browserFor(t);
  if (!browser) return;
  const { url, project, cards } = await gallery(t,3);
  const tab = await browser.open(url);
  await tab.until("document.querySelector('[data-shipped]')");
  const text = () => tab.eval("document.querySelector('#shipped-list').textContent");
  const tick = () => tab.eval("import('/app.js').then(m => m.tick())");
  assert.match(await text(), /Still looking for pictures: 0 of 3 finished cards checked/);
  await tab.eval("window.second = document.querySelectorAll('[data-shipped]')[1]; second.focus()");
  await collect(project, cards.slice(0,1));
  await tick();
  assert.match(await text(), /1 of 3/);
  assert.equal(await tab.eval('second.isConnected'), true);
  const image = fs.readFileSync(path.join(import.meta.dirname,'../examples/stockwell/pictures/sales-by-hour.png'));
  save(project.key,'1',{media:[keep(project.key,'1','hour.png',image)]});
  await collect(project,cards);
  await tick();
  assert.doesNotMatch(await text(), /Still looking/);
  assert.equal(await tab.eval("second.isConnected"), false);
  assert.equal(await tab.eval("document.activeElement === document.querySelectorAll('[data-shipped]')[1]"), true);
  assert.equal(await tab.eval("document.activeElement.querySelector('b')?.textContent"), 'Boat 1');
  assert.deepEqual(tab.errors, []);
});

test('an ungrouped board keeps portrait results tall beside landscape pictures', async t => {
  const browser = await browserFor(t);
  if (!browser) return;
  const { url, project } = await gallery(t,2);
  const media = [[320, 640], [640, 320]].map(([w,h], i) =>
    keep(project.key, '0', i+'.png', png(new Canvas(w,h))));
  save(project.key,'0',{media});
  const tab = await browser.open(url);
  try {
    await tab.until("document.querySelector('[data-shipped]')");
    assert.equal(await tab.eval("document.querySelector('#map .group h3').textContent"), 'All cards');
    await tab.eval("document.querySelector('[data-shipped]').click()");
    assert.deepEqual(await tab.eval("[...document.querySelectorAll('#box figure')].map(e => e.classList.contains('tall'))"), [true,false]);
  } finally { await tab.close(); }
});

function galleryTiming(plain, runs) {
  const opened = runs.filter(r => r.open < 1000);
  if (!opened.length) return 'fail';
  if (plain > 34) return 'unmeasurable';
  return opened.some(r => r.p95 <= 34) ? 'pass' : 'fail';
}

test('gallery timing needs a plain scroll within 34 ms on the same display', () => {
  const fast = {open:999, p95:34}, slow = {open:500, p95:66.7};
  assert.equal(galleryTiming(66.6, [slow]), 'unmeasurable');
  assert.equal(galleryTiming(34, [slow]), 'fail');
  assert.equal(galleryTiming(16.7, [slow, fast]), 'pass');
  assert.equal(galleryTiming(16.7, [slow, {...fast, open:1000}]), 'fail');
  assert.equal(galleryTiming(66.6, [{...slow, open:1000}]), 'fail');
});

test('300 finished cards open with previews and scroll to the end', async t => {
  const browser = await browserFor(t);
  if (!browser) return;
  const { url, project, cards } = await gallery(t,300);
  const file = path.join(import.meta.dirname,'../examples/stockwell/pictures/sales-by-hour.png');
  await collect(project,[done('seed',[{file}])]);
  const [seed] = load(project.key).seed.media;
  const dir = path.join(process.env.AGENTTALES_HOME,'shipped',fs.readdirSync(path.join(process.env.AGENTTALES_HOME,'shipped'))[0]);
  const entries = {};
  for (const {id} of cards) {
    const item = { ...seed };
    for (const k of ['file','small']) {
      item[k] = id + '-' + seed[k];
      fs.copyFileSync(path.join(dir,seed[k]),path.join(dir,item[k]));
    }
    entries[id] = {rules:2, auto:true, text:'The boat has a sail. '.repeat(26), media:[item]};
  }
  writeJson(path.join(dir,'shipped.json'), entries);
  // A hosted display can miss the frame budget even on a plain page.
  const control = await browser.open('about:blank');
  await control.until("document.readyState === 'complete' && document.body !== null");
  const baseline = await control.eval(`(async () => {
    document.body.style.cssText = 'height:12000px;background:repeating-linear-gradient(white,gray 180px)';
    const frames = [];
    let last = await new Promise(requestAnimationFrame);
    for (let i=0; i<100; i++) {
      scrollBy(0, 100);
      const now = await new Promise(requestAnimationFrame);
      frames.push(now-last);
      last = now;
    }
    return {p95:frames.sort((a,b) => a-b)[95], distance:scrollY};
  })()`);
  await control.close();
  t.diagnostic('Plain scroll: ' + JSON.stringify(baseline));
  assert.equal(baseline.distance, 10000);
  assert.ok(Number.isFinite(baseline.p95) && baseline.p95 > 0);
  const runs = [];
  for (let i=0; i<3; i++) {
    const tab = await browser.open(url);
    await tab.until("document.querySelectorAll('.pic img').length === 12 && [...document.images].slice(0,6).every(i => i.complete)");
    const stats = await tab.eval(`(async () => {
      await Promise.all([...document.images].slice(0,6).map(i => i.decode()));
      const resources = performance.getEntriesByType('resource');
      const open = performance.now(), bytes = resources.reduce((n,r) => n + r.transferSize, 0);
      const original = resources.some(r => r.name.endsWith('${seed.file}'));
      document.querySelector('.more').click();
      const frames = [];
      let last;
      while (scrollY + innerHeight < document.documentElement.scrollHeight - 1 && frames.length < 500) {
        const now = await new Promise(requestAnimationFrame);
        if (last) frames.push(now-last);
        last = now;
        scrollBy(0, 100);
      }
      frames.sort((a,b) => a-b);
      return { open, bytes, original, p95:frames[Math.floor(frames.length*.95)], frames:frames.length,
        count:document.querySelectorAll('[data-shipped]').length, bottom:scrollY+innerHeight >= document.documentElement.scrollHeight-1 };
    })()`);
    runs.push(stats);
    assert.deepEqual(tab.errors, []);
    await tab.close();
  }
  t.diagnostic(JSON.stringify(runs));
  assert.ok(runs.every(r => r.count === 300 && r.bottom && r.frames > 100 && !r.original && r.bytes < 1500000));
  assert.ok(runs.every(r => Number.isFinite(r.p95) && r.p95 > 0));
  const timing = galleryTiming(baseline.p95, runs);
  if (timing === 'unmeasurable') t.diagnostic('Gallery timing unmeasurable. Plain scroll exceeded 34 ms.');
  assert.notEqual(timing, 'fail');
});

test('newest first and a broken card cannot stop the following ones', async t => {
  const d = room(t), project = {key:'pond'};
  const cards = [done('3',[],null,120000),done('2',[{file:null}],null,110000),
    done('1',[attachment(d,'boat.png',PNG(600,400))])];
  // At the middle card's error only the newest entry should be on disk.
  const savedAtError = [];
  t.mock.method(console, 'error', () => savedAtError.push(Object.keys(load('pond'))));
  await collect(project,cards);
  assert.deepEqual(savedAtError, [['1']]);
  assert.ok(load('pond')[3]);
  assert.equal(load('pond')[1].media.length,1);
  assert.equal(looking(project,cards),null);
});

test('measuring old code resolves LFS from local files only', async t => {
  const d = room(t), bytes = PNG(900,600);
  const id = createHash('sha256').update(bytes).digest('hex');
  const dir = path.join(d,'.git/lfs/objects',id.slice(0,2),id.slice(2,4));
  fs.mkdirSync(dir, { recursive:true });
  const pointer = Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${id}\nsize ${bytes.length}\n`);
  assert.deepEqual(localLfs(d,pointer),pointer);
  fs.writeFileSync(path.join(dir,id),bytes);
  assert.deepEqual(localLfs(d,pointer),bytes);
  assert.deepEqual(localLfs(d,bytes),bytes);
});

test('only the picture still present at the end of the commit range is offered', async t => {
  const { repo, git, db } = kangentic(room(t));
  db.close();
  const from = git('rev-parse', 'HEAD');
  for (const [i, name] of ['discard.png', 'renamed.png', 'merge.png', 'kept.png'].entries()) {
    attachment(repo, name, PNG(800 + i, 500));
  }
  git('add', '.');
  git('commit', '-qm', 'try four views');
  git('switch', '-qc', 'side');
  git('rm', '-q', 'merge.png');
  git('commit', '-qm', 'drop one on a side branch');
  git('switch', '-q', 'main');
  git('rm', '-q', 'discard.png');
  git('mv', 'renamed.png', 'reference.png');
  git('commit', '-qm', 'remove two more');
  git('merge', '-q', '--no-edit', 'side');
  const to = git('rev-parse', 'HEAD');
  // Later work in the checkout must have no bearing on this finished range.
  attachment(repo, 'discard.png', PNG(850,500));
  await collect({ key:'lamp', path:repo }, [done('1', [], { from, to })]);
  assert.deepEqual(load('lamp')[1].media.map(m => m.title), ['Kept']);
});

test('explicit lists with empty or mixed titles keep their first six pictures, even on refresh', async t => {
  const d = room(t);
  const names = ['before.png', 'room-v2.png', 'room-final.png', 'shared.png', 'other.png', 'six.png', 'extra.png'];
  for (const [i, name] of names.entries()) {
    const { file } = attachment(d, name, PNG(700 + i, 500));
    fs.utimesSync(file, 1, 1000 + i * 12 * 3600);
  }
  writeJson(path.join(d,'agenttales.json'), { name:'Rooms', cards: [
    { id:'a', state:'done', finishedAt:ago(100000), pictures:names },
    { id:'b', state:'done', finishedAt:ago(90000), pictures:['shared.png'] },
    { id:'c', state:'done', finishedAt:ago(80000), pictures:['shared.png', {file:'other.png',title:'Across the hall'}] }
  ] });
  saveConfig({folders:[d]});
  const watch = new Watch();
  await watch.find();
  const state = watch.state.get('rooms');
  watch.read(state);
  const { project, board } = state;
  save(project.key,'b',{auto:true, media:[keep(project.key,'b','shared.png',PNG(703,500))]});
  await collect(project,board.cards);
  const {a,b,c} = load(project.key);
  assert.deepEqual(a.media.map(m => m.w), [700,701,702,703,704,705]);
  assert.deepEqual(b.media.map(m => m.w), [703]);
  assert.deepEqual(c.media.map(m => m.title), ['Shared','Across the hall']);
  assert.ok([a,b,c].every(entry => !entry.auto));
});

test('PNG average and Paeth filters combine the previous row and the left pixel', () => {
  for (const row of [[3,25,35], [4,20,30]]) {
    const bytes = sample(0,8,[0,10,40,...row],{w:2,h:2});
    assert.deepEqual([...shrink(bytes).rgb], [10,10,10,40,40,40,30,30,30,70,70,70]);
  }
});

test('the PNG pixel limit is checked before decompression', t => {
  const bytes = sample(0,8,[0],{w:5000,h:5001});
  const inflate = t.mock.method(zlib,'inflateSync', () => Buffer.alloc(0));
  assert.equal(shrink(bytes),null);
  assert.equal(inflate.mock.callCount(),0);
});

test('a missing attachment keeps its last copy even when the range still has commits', async t => {
  const d = room(t), { repo, git, db } = kangentic(d);
  db.close();
  const from = git('rev-parse', 'HEAD');
  git('commit', '-qm', 'a change without pictures', '--allow-empty');
  const media = [keep('lamp','1','shade.png',PNG(700,500))];
  save('lamp','1',{auto:true, media});
  await collect({key:'lamp', path:repo},[done('1', [], {from, to:git('rev-parse','HEAD')})]);
  assert.deepEqual(load('lamp')[1], {auto:true, media, rules:2});
  assert.ok(fs.existsSync(path.join(d,'home/shipped/lamp',media[0].file)));
});

test('a Git file that cannot be kept leaves its place for a usable picture', async t => {
  const { repo, git, db } = kangentic(room(t));
  db.close();
  const from = git('rev-parse', 'HEAD');
  attachment(repo,'a.gif',Buffer.alloc(2000001));
  attachment(repo,'b.png',Buffer.concat([PNG(810,600),Buffer.alloc(2000001)]));
  for (let i=0; i<6; i++) attachment(repo,'view-'+i+'.png',PNG(900+i,600));
  git('add','.');
  git('commit','-qm','six views and two oversized files');
  await collect({key:'lamp', path:repo},[done('1',[],{from,to:git('rev-parse','HEAD')})]);
  assert.deepEqual(load('lamp')[1].media.map(m => m.w), [900,901,902,903,904,905]);
});

test('losing the lock file after a completed write does not report a failed save', t => {
  const d = room(t), lock = path.join(d, 'home/shipped/lamp/shipped.json.lock');
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => {
    rename(from, to);
    if (to + '.lock' === lock) fs.unlinkSync(lock);
  });
  save('lamp', '1', {text:'Saved', media:[]});
  assert.equal(load('lamp')[1].text, 'Saved');
});

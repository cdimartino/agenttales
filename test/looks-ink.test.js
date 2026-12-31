// Find the text by its contents, so new places showing the same data are tested too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { decode, site } from './looks-help.js';

const MARK = 'KITE', shapes = ['cells','tiles','comb','track','wall','rack'];
const ordinary = ['မြွှာ క్ష్మి Ổn','ที่นี่ ស្ត្រី جِيم'];
const titles = ['မြန်မာ ကြွ','క్ష్మి స్త్రీ','Ổn định Ấm','ที่นี่ ผู้ใหญ่','Tiếng Việt ổn'];
const tall = ['\u05d0\u0307\u05a8\u0595\ufb1e\u05ab\u05ac', '\u201c\u0597\u1df5\u1ad9',
  ...['\u06e5','\u06e6','\ufc5e','\ufe70'].map(c => '\u05d0' + c.repeat(60))];
const stacked = [...tall, '\u05d0'+'\u200c\u033f'.repeat(120),'\u05d0'+'\u033f'.repeat(120),'\u05d0'+'\u0333'.repeat(120),
  'ก'+'็'.repeat(80),'Z'+'\u0310\u0308\u0344\u035d\u0361\u0322\u0327\u0353\u0359\u035c'.repeat(9)];

async function filled(t,word) {
  const f = await site(t); if (!f) return;
  const s = f.watch.state.get('a'), w = MARK+' '+word, link = {label:w,url:'https://example.test/'};
  Object.assign(s.project,{name:w,about:w,links:[link]});
  s.board.steps = [w,'Next'];
  s.board.cards = s.board.cards.map((c,i) => ({...c,
    title:word === ordinary[0] ? titles[i]+' '+MARK : w,group:w,summary:w,step:c.step && w,links:[link],
    ...(c.waiting ? {waiting:{text:w,detail:'Agent: '+w,links:[],choices:[{text:w}]}} : {}),
    ...(c.state === 'done' ? {finishedAt:'2026-01-02T10:00:00Z'} : {})}));
  for (const k of ['b','c']) f.watch.state.set(k,{...s,project:{...s.project,key:'demo:'+k,slug:k}});
  f.watch.left = [{slug:'h',why:'hidden',name:w,reason:'Hidden',fix:'Add it.'},{slug:'m',why:'missing',name:'Folder',where:'~/'+w,reason:'No board',fix:'Check it.'}];
  // A refresh during a long capture must keep showing titles on the map.
  const look = {map:{label:'title'}};
  if (w.length <= 40) {
    look.words = {map:w,now:w,shipped:w,next:w};
    look.headings = {size:'large',style:'label'};
  }
  f.write(look);
  f.hasHeadings = !!look.words;
  return f;
}
// Show only the ink of marked words, in red on white.
const setup = `{
  window.places = [...document.querySelectorAll('body *')].filter(e => !e.matches('script,style,title') && e.getClientRects().length &&
    [...e.childNodes].some(n => n.nodeType === 3 && n.data.includes('${MARK}')));
  window.nameOf = e => {
    const path = [];
    for (let x=e; x && x !== document.body && path.length<3; x=x.parentElement)
      path.unshift(x.localName+(x.id ? '#'+x.id : x.classList.length ? '.'+x.classList[0] : ''));
    return path.join(' ');
  };
  for (const e of places) {
    const s = getComputedStyle(e);
    e.dataset.ink = s.webkitLineClamp !== 'none' || s.textOverflow === 'ellipsis' ? 'short' : 'whole';
  }
  const only = new CSSStyleSheet(); window.unclip = new CSSStyleSheet();
  only.replaceSync(\`
    *,*::before,*::after{background:none!important;border-color:transparent!important;box-shadow:none!important;outline-color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration:none!important;caret-color:transparent!important;rotate:none!important}
    html,body,dialog{background:white!important}
    img,video,textarea,.slats{visibility:hidden!important} ::marker{color:transparent!important}
    .red{-webkit-text-fill-color:red!important}\`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets,only,unclip];
}`;
// Keep intentional ellipses and line clamps in place when comparing the ink.
const uncut = `[data-ink=whole],main li,.c,.pic,.detail{overflow:visible!important;clip-path:none!important;border-radius:0!important} [data-ink=short]{overflow:clip!important;overflow-clip-margin:12px!important}`;
const red = (img,i,j) => img.at(i,j)[1] < 170;

async function visit(f,view,job) {
  const [route,width] = view;
  const p = await f.open(route.replace('?box',''),width,width===375);
  const file = path.join(f.project.path,'ink'+width+'.png');
  await p.eval(`document.querySelectorAll('details').forEach(d => d.open = true)`);
  if (route.includes('box')) await p.eval(`document.querySelector('[data-shipped]').click()`);
  await p.eval(setup);
  // With section headings the project has 26 places. A long attack without a
  // look has 22. Opening a piece adds four. The list has 17.
  const headings = f.hasHeadings ? 4 : 0;
  const minimum = route==='/' ? 16 : (route.includes('box') ? 25 : 21)+headings;
  assert.ok(await p.eval('places.length') >= minimum,view.join(' '));
  await job(p,async () => { await p.picture(file); return decode(fs.readFileSync(file)); },view.join(' '));
  await p.close();
}
async function bothWidths(f,route,job) {
  await Promise.all([1280,375].map(width => visit(f,[route,width],job)));
}
const routes = ['/p/a','/p/a?box','/'];

test('ordinary writing keeps all its ink in every place and on every map', async t => {
  const lost = new Set();
  for (const word of ordinary) {
    const f = await filled(t,word); if (!f) return;
    for (const route of routes) await bothWidths(f,route,async (p,shot,name) => {
      await p.eval(`places.forEach(e => e.classList.add('red'))`);
      if (route === '/p/a') assert.equal(await p.eval("places.filter(e=>e.matches('.cells .t')).length"),5);
      for (const shape of route === '/p/a' ? shapes : ['']) {
        if (shape) await p.eval(`document.querySelector('#map').dataset.shape='${shape}'`);
        const a = await shot();
        const boxes = await p.eval(`(() => {
          unclip.replaceSync(${JSON.stringify(uncut)});
          return places.map(e => {
            const r = e.getBoundingClientRect();
            return [nameOf(e),r.left,r.top+scrollY,r.width,r.height,e.matches('.cells .t')];
          });
        })()`);
        const b = await shot();
        await p.eval(`unclip.replaceSync('')`);
        for (const [place,x,y,w,h,title] of boxes) {
          if (shape !== 'cells' && shape && !title) continue;
          let whole = 0, gone = 0;
          for (let j=Math.max(0,Math.floor(y)-14);j<Math.min(a.h,b.h,y+h+14);j++) {
            for (let i=Math.max(0,Math.floor(x));i<Math.min(a.w,x+w);i++) {
              if (!red(b,i,j)) continue;
              whole++;
              if (!red(a,i,j)) gone++;
            }
          }
          if ((!whole && title && shape) || gone > whole*.01) lost.add(`${place}, ${name} ${shape}: ${gone} of ${whole}`);
        }
      }
    });
  }
  assert.deepEqual([...lost],[]);
});

async function crossing(p,shot,name,over,mine = '') {
  const words = await p.eval(`(() => {
    const out = [], w = document.createTreeWalker(document.querySelector('dialog[open]') || document.body,NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, e = n.parentElement;
      if (!n.data.trim() || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      const own = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(n);
      for (const q of r.getClientRects()) {
        const right = Math.min(q.right,own.right);
        if (right-q.left > 1) out.push([places.indexOf(e),nameOf(e),q.left,q.top+scrollY,
          right-q.left,q.height,!!e.closest('${mine || 'x-none'}')]);
      }
    }
    return out; })()`);
  // Colour one group at a time and look for its ink on the other groups.
  for (let phase=0;phase<4;phase++) {
    await p.eval(`places.forEach((e,i) => e.classList.toggle('red',${mine ? `!!e.closest('${mine}') && ` : ''}i%4===${phase}))`);
    const a = await shot();
    for (const [who,place,x,y,w,h,own] of words) {
      if (own || !mine && who >= 0 && who%4 === phase) continue;
      let hit = 0, all = 0; // the band where letters sit
      for (let j=Math.max(0,Math.ceil(y+h*.25));j<Math.min(a.h,y+h*.8);j++) {
        for (let i=Math.max(0,Math.floor(x));i<Math.min(a.w,x+w);i++) {
          all++;
          if (red(a,i,j)) hit++;
        }
      }
      if (hit > all*(mine ? 0 : .03)) over.add(`${place}, ${name}: ${hit} of ${all}`);
    }
  }
}
test('stacked marks and ordinary writing stay off everybody else’s words', async t => {
  const over = new Set();
  for (const word of [stacked.join(' '),ordinary[0]]) {
    const f = await filled(t,word); if (!f) return;
    for (const route of routes) await bothWidths(f,route,(p,shot,name) => crossing(p,shot,name,over));
  }
  assert.deepEqual([...over],[]);
});
test('even words that were never calmed stay in their own project’s row', async t => {
  const f = await filled(t,'plain'); if (!f) return; const over = new Set();
  for (const route of ['/','/p/a']) await bothWidths(f,route,async (p,shot,name) => {
    await p.eval(`document.querySelectorAll('.projects [data-slug=b],#omitted [data-slug=h],#you li:last-child,#others li:last-child').forEach(li => {
      li.classList.add('wild');
      for (const e of places) if (li.contains(e)) e.textContent = '${MARK} \u05d0'+'\u033f'.repeat(120)+'\u0333'.repeat(120);
    })`);
    await crossing(p,shot,name,over,'.wild');
  });
  assert.deepEqual([...over],[]);
});

// Ignore at most two levels of rounding in an eight-bit channel.
function hasInk(pixel, paper) {
  return pixel.some((v, i) => Math.abs(v - paper[i]) > 2);
}

test('ink comparison distinguishes shade rounding from a lost stroke', () => {
  const paper = [245,240,230];
  assert.equal(hasInk([245,239,231], paper), false);
  assert.equal(hasInk([245,237,230], paper), true);
  assert.equal(hasInk([50,56,60], paper), true);
  assert.equal(hasInk([51,55,60], paper), true);
  assert.equal(hasInk(paper, paper), false);
});

function missingInk(actual, expected) {
  const painted = new Set(actual);
  return expected.filter(point => !painted.has(point));
}

test('clipping must preserve every reference pixel even with extra edge ink', () => {
  assert.deepEqual(missingInk([9,12,13], [12,13]), []);
  assert.deepEqual(missingInk([9,12], [12,13]), [13]);
});

test("a question's letters stay in its own box", async t => {
  const f = await site(t); if (!f) return;
  const { board } = f.watch.state.get('a');
  const waiting = board.cards.find(c => c.waiting);
  board.cards = ['One', 'Two', 'Three'].map(id => ({ ...waiting, id, title: id }));
  for (const width of [1280,375]) {
    const p = await f.open('/p/a', width);
    const file = path.join(f.project.path,'questions.png');
    const shot = async () => { await p.picture(file); return decode(fs.readFileSync(file)); };
    await p.eval(`window.boxes = [...document.querySelectorAll('#you .ask')];
      window.middle = boxes[1].querySelector('h3');
      boxes[0].querySelector('button.primary').focus(); true`);
    await shot();
    for (const word of tall) {
      await p.eval('middle.textContent = ' + JSON.stringify(word));
      const visible = await shot();
      const neighbours = await p.eval(`middle.style.visibility = 'hidden';
        [boxes[0],boxes[2]].map(e => { const b = e.getBoundingClientRect(); return [Math.ceil(b.top+scrollY), Math.floor(b.height)-1] })`);
      const hidden = await shot();
      await p.eval("middle.style.visibility = ''");
      for (const range of neighbours)
        assert.ok(visible.rows(...range).equals(hidden.rows(...range)), width + ' ' + word.codePointAt(1).toString(16));
    }
    await p.eval("middle.textContent = 'بۥ'; boxes[0].querySelector('button.primary').focus()");
    const [title, button] = await p.eval(`[middle, document.activeElement].map(e => {
      const r = e.getBoundingClientRect();
      return [Math.floor(r.x),Math.floor(r.y+scrollY),Math.ceil(r.width),Math.ceil(r.height)] })`);
    // Compare each title to its own background. Clipping can change
    // corner shading and add a faint edge pixel on hosted Linux.
    const withoutTitle = async () => {
      await p.eval("middle.style.visibility = 'hidden'");
      const paper = await shot();
      await p.eval("middle.style.visibility = ''");
      return paper;
    };
    const normal = await shot(), clippedPaper = await withoutTitle();
    await p.eval("boxes.forEach(e => e.style.overflow = 'visible')");
    const lifted = await shot(), openPaper = await withoutTitle();
    const ink = (image, paper) => {
      const points = [];
      for (let j=title[1]-8;j<title[1]+title[3]+8;j++) {
        for (let i=0;i<image.w;i++)
          if (hasInk(image.at(i,j), paper.at(i,j))) points.push(j*image.w+i);
      }
      return points;
    };
    const actual = ink(normal,clippedPaper), expected = ink(lifted,openPaper);
    assert.ok(expected.length, 'title must paint');
    assert.deepEqual(missingInk(actual, expected), [], 'ordinary ink at ' + width);
    // The rounded corners can rasterize differently with a clip. Compare
    // the entire straight span of each of the four sides of the outline.
    const [x,y,w,h] = button;
    assert.ok(await p.eval("document.activeElement.matches('button:focus-visible')"));
    const same = (i,j) => assert.deepEqual(normal.at(i,j),lifted.at(i,j));
    for (let i=x+8;i<x+w-8;i++) for (let k=1;k<=6;k++) { same(i,y-k); same(i,y+h+k); }
    for (let j=y+8;j<y+h-8;j++) for (let k=1;k<=6;k++) { same(x-k,j); same(x+w+k,j); }
    await p.close();
  }
});

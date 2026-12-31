import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lookFor } from '../src/looks.js';
import { serve } from '../src/server.js';
import { Watch } from '../src/watch.js';
import { chrome } from '../tools/look.js';
import { browser as motionBrowser, media } from '../site/_tools/browser.js';

import { room } from './help.js';
import { after } from 'node:test';
import zlib from 'node:zlib';
import { ratio, distance, states } from '../web/looks/colour.js';

// Only the non-interlaced, 8-bit RGB or RGBA screenshots written by Chrome.
export function decode(b) {
  const data = [];
  let w, h, channels;
  for (let p = 8; p < b.length;) {
    const length = b.readUInt32BE(p), type = b.toString('latin1',p+4,p+8);
    const chunk = b.subarray(p+8,p+8+length);
    if (type === 'IHDR') {
      w = chunk.readUInt32BE(0);
      h = chunk.readUInt32BE(4);
      assert.ok(chunk[8] === 8 && [2,6].includes(chunk[9]) && !chunk[12]);
      channels = chunk[9] === 6 ? 4 : 3;
    }
    if (type === 'IDAT') data.push(chunk);
    p += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(data)), stride = w*channels, pixels = Buffer.alloc(stride*h);
  for (let y=0; y<h; y++) {
    const start = y*(stride+1), filter = raw[start];
    for (let x=0; x<stride; x++) {
      const i = y*stride+x;
      const left = x >= channels ? pixels[i-channels] : 0;
      const above = y ? pixels[i-stride] : 0;
      const corner = y && x >= channels ? pixels[i-stride-channels] : 0;
      let prediction = 0;
      if (filter === 1) prediction = left;
      if (filter === 2) prediction = above;
      if (filter === 3) prediction = (left+above) >> 1;
      if (filter === 4) {
        const estimate = left+above-corner;
        const a = Math.abs(estimate-left), b = Math.abs(estimate-above), c = Math.abs(estimate-corner);
        prediction = a <= b && a <= c ? left : b <= c ? above : corner;
      }
      pixels[i] = raw[start+1+x]+prediction;
    }
  }
  return { w, h, rows: (y,count) => pixels.subarray(y*stride,(y+count)*stride),
    at(x,y) {
      const i = y*stride+x*channels;
      return [pixels[i],pixels[i+1],pixels[i+2]];
    } };
}

export async function measure(p,file,which,allowMends = false) {
  // Include any state the board happens not to have, in the real cells layout.
  await p.eval(`(() => {
    const cells = document.querySelector('.cells');
    for (const state of ['done','doing','waiting','todo','planned']) {
      if (document.querySelector('button.c.'+state)) continue;
      const b = cells.firstElementChild.cloneNode(true);
      b.className = 'c '+state;
      cells.append(b);
    }
    document.documentElement.classList.add('reduce-motion');
    scrollTo(0,0);
  })()`);
  await p.picture(file);
  const visible = decode(fs.readFileSync(file));
  const data = await p.eval(`(() => {
    const words = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const rgb = c => c.match(/[\\d.]+/g).slice(0,3).map(Number);
    const box = r => [r.x,r.y+scrollY,r.width,r.height];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.data.trim()) continue;
      const r = document.createRange(), c = getComputedStyle(n.parentElement);
      r.selectNodeContents(n);
      // Chrome can report the entire range behind an ellipsis, extending
      // across the next label. Count the ink inside the actual clip only.
      const clip = c.overflowX === 'hidden' && c.textOverflow === 'ellipsis'
        ? n.parentElement.getBoundingClientRect() : null;
      for (const q of r.getClientRects()) {
        const left = clip ? Math.max(q.left, Math.round(clip.left)) : q.left;
        const right = clip ? Math.min(q.right, Math.round(clip.right)) : q.right;
        if (right > left) words.push({text:n.data.trim().slice(0,32),fg:rgb(c.color),
          large:parseFloat(c.fontSize) >= (+c.fontWeight >= 700 ? 18.67 : 24),box:[left,q.y+scrollY,right-left,q.height]});
      }
    }
    const cells = ['done','doing','waiting','todo','planned'].map(state => {
      const e = document.querySelector('button.c.'+state);
      return {state,box:box(e.getBoundingClientRect())};
    });
    window.hideInk = new CSSStyleSheet();
    hideInk.replaceSync('* { -webkit-text-fill-color: transparent!important; text-shadow:none!important }');
    document.adoptedStyleSheets.push(hideInk);
    return {words,cells,
      problems:document.querySelector('#look-note details')?.textContent || '',width:document.documentElement.scrollWidth};
  })()`);
  if (!allowMends) assert.equal(data.problems,'',which+' '+data.problems);
  assert.equal(data.width,visible.w,which);
  await p.picture(file);
  const img = decode(fs.readFileSync(file));
  // Remove the cards without reflow. This leaves the exact neighbouring paint
  // (including a shelf, a group colour or an image) at every sample point.
  await p.eval("hideInk.replaceSync('#map button.c { visibility:hidden!important }')");
  await p.picture(file);
  const paper = decode(fs.readFileSync(file));
  await p.eval('document.adoptedStyleSheets = document.adoptedStyleSheets.filter(x=>x!==hideInk)');
  let checked = 0;
  for (const {text,fg,large,box:[x,y,w,h]} of data.words) {
    let worst = Infinity;
    for (let j=Math.max(0,Math.floor(y));j<Math.min(img.h,y+h);j++)
      for (let i=Math.max(0,Math.floor(x));i<Math.min(img.w,x+w);i++) {
        const bg = img.at(i,j), painted = visible.at(i,j);
        if (bg.some((v,k) => v !== painted[k])) worst = Math.min(worst,ratio(fg,bg));
      }
    if (worst !== Infinity) checked++;
    assert.ok(worst >= (large ? 3 : 4.5),which+' '+text+' '+worst);
  }
  assert.ok(checked>25,which);
  const samples = [], edges = {};
  for (const {state,box:[x,y,w,h]} of data.cells) {
    const pixels = [];
    // Find the first painted row and column. Fractional origins snap
    // either way, which matters for a narrow dashed border.
    const changed = (i,j) => img.at(i,j).some((v,k) => v !== paper.at(i,j)[k]);
    let left = Math.floor(x), top = Math.floor(y);
    const width = Math.round(w), height = Math.round(h);
    if (x !== left && !Array.from({length:height},(_,j) => j).some(j => changed(left,top+j))) left++;
    if (y !== top && !Array.from({length:width},(_,i) => i).some(i => changed(left+i,top))) top++;
    // Count actual paint, including the curved or slanting sides. Require
    // contrast around the card so one bright stripe alone cannot pass.
    const quarters = [0,0,0,0];
    let edge = 0;
    for (let i=0;i<width;i++) for (let j=0;j<height;j++) {
      if (ratio(img.at(left+i,top+j),paper.at(left+i,top+j))<3) continue;
      quarters[Number(i>=width/2)+2*Number(j>=height/2)]++;
      if (i<2 || j<2 || i>=width-2 || j>=height-2) edge++;
    }
    const strong = quarters.reduce((a,b)=>a+b);
    assert.ok(strong >= w+h && quarters.every(n => n >= (w+h)/12),which+' '+state+' contrast '+strong+' ('+quarters+')');
    // Compare only the common part of the two silhouettes.
    for (let i=0;i<20;i++) for (let j=0;j<20;j++) {
      const u = left+Math.floor(width*(i+.5)/20), v = top+Math.floor(height*(j+.5)/20);
      pixels.push(changed(u,v) ? img.at(u,v) : null);
    }
    for (const a of samples) {
      let sum = 0, count = 0;
      for (const [i,c] of pixels.entries()) if (c && a.pixels[i]) {
        sum += distance(c,a.pixels[i]);
        count++;
      }
      const mean = sum/count;
      assert.ok(mean >= .10,which+' '+a.state+'/'+state+' '+mean);
    }
    samples.push({state,pixels});
    edges[state] = edge/(4*(w+h-4));
  }
  return edges;
}

// A tiny TrueType fixture. ASCII '0' through 'z' map to rectangles of
// different sizes. The stacked version has ink but no advance.
export function testFont(kind, bottom = 0) {
  const join = (...parts) => Buffer.concat(parts);
  function words(...values) {
    const b = Buffer.alloc(values.length*2);
    values.forEach((v,i) => b.writeUInt16BE(v & 65535,i*2));
    return b;
  }
  const longs = (...values) => words(...values.flatMap(x => [x>>>16,x]));
  const n = 76, glyphs = [];
  for (let i=1;i<n;i++) {
    const w = 100+60*(i%10), h = 300+60*Math.floor(i/10);
    // One contour. Four on-curve points followed by x and y deltas.
    glyphs.push(words(1,0,bottom,w,h,3,0,257,257,0,0,w,0,bottom,h-bottom,0,bottom-h,0));
  }
  const tables = {
    'OS/2':join(words(4,400,400,5,0),Buffer.alloc(32),longs(1,0,0,0),Buffer.from('NONE'),
      words(64,48,122,800,0,0,800,200),longs(1,0),words(400,800,0,32,1)),
    cmap:join(words(0,1,3,1),longs(12),words(4,32,0,4,4,1,0,122,-1,0,48,-1,-47,1,0,0)),
    glyf:join(...glyphs),
    head:join(longs(65536,65536,0,0x5f0f3cf5),words(3,800),Buffer.alloc(16),words(0,bottom,700,800,0,8,2,1,0)),
    hhea:join(longs(65536),words(800,-200,0,0,0,-700,700,1,0,0,0,0,0,0,0,n)),
    hmtx:Buffer.alloc(4*n),
    loca:longs(0,...Array.from({length:n},(_,i) => i*glyphs[0].length)),
    maxp:join(longs(65536),words(n,4,1,0,0,1,0,0,0,0,0,0,0,0)),
    name:join(words(0,1,18,3,1,1033,1,10,0),Buffer.from('Stack','utf16le').swap16()),
    post:join(longs(0x30000),Buffer.alloc(28))
  };
  if (kind !== 'stacked') {
    for (let i=0;i<n;i++) tables.hmtx.writeUInt16BE(800,i*4);
    tables.hhea.writeUInt16BE(800,10);
    const [axis,min,base,max] = kind === 'blank-small' ? ['opsz',16,32,32] :
      kind === 'blank-bold' ? ['wght',700,900,900] : ['wght',400,400,900];
    tables.fvar = join(words(1,0,16,2,1,20,0,8),Buffer.from(axis),
      longs(min<<16,base<<16,max<<16),words(0,256));
    // The ordinary face widens each rectangle at 900. The two faulty
    // faces flatten it at the low end of their axis, preserving advance.
    // Explicit all-points list (0x2000 and a zero count) for FreeType.
    // Pad each odd-sized tuple for the table’s two-byte offsets.
    const tuples = glyphs.map(g => {
      if (kind === 'variable') return join(words(1,10,11,0xa000,0x4000),Buffer.from([0,7,0,0,100,100,0,0,0,0,0x87,0]));
      const h = g.readUInt16BE(8);
      return join(words(1,10,19,0xa000,0xc000),Buffer.of(0),words(0x8747,0,-h,-h,0,0,0,0,0),Buffer.of(0));
    });
    const start = 20+2*(n+1);
    tables.gvar = join(words(1,0,1,0),longs(start),words(n,0),longs(start),
      words(0,...Array.from({length:n},(_,i)=>i*tuples[0].length/2)),...tuples);
  }
  // Sorted tables with four-byte alignment and TrueType checksums.
  const tags = Object.keys(tables).sort();
  const entries = [], data = [];
  let offset = 12+16*tags.length, head;
  function sum(b) {
    let total = 0;
    for (let i=0;i<b.length;i+=4) total += b.readUInt32BE(i);
    return total;
  }
  for (const tag of tags) {
    const bytes = tables[tag];
    const padded = join(bytes,Buffer.alloc((-bytes.length)&3));
    if (tag === 'head') head = offset;
    entries.push(Buffer.from(tag),longs(sum(padded),offset,bytes.length));
    data.push(padded);
    offset += padded.length;
  }
  const font = join(longs(65536),words(tags.length,128,3,16*tags.length-128),...entries,...data);
  font.writeUInt32BE((0xb1b0afba-sum(font))>>>0,head+8);
  return font;
}

export function fixture(t) {
  const dir = room(t), project = { key:'demo:a', slug:'a', path:dir };
  const yours = path.join(dir,'home/looks/a'), shared = path.join(dir,'.agenttales/look');
  const write = (settings, folder = yours) => {
    fs.mkdirSync(folder,{ recursive:true });
    // Equal-length cases (link.svg then pipe.svg) can land in one filesystem
    // tick. Give each fixture a distinct inode so the cache sees the edit.
    const next = path.join(folder,'look.tmp');
    fs.writeFileSync(next,JSON.stringify(settings));
    fs.renameSync(next,path.join(folder,'look.json'));
  };
  return { project, yours, shared, write, read: () => lookFor(project,[project]) };
}
export let browser;
after(() => browser?.close());
export async function site(t) {
  if (!browser) {
    try { browser = await chrome(); }
    catch (e) { if (e.code !== 'NO_CHROME') throw e; t.skip(e.message); return; }
  }
  const f = fixture(t), watch = new Watch(), sent = [];
  const board = {
    name:'Fixture',canAnswer:true,goes:{card:'Saved to the fixture.',feedback:'Saved in the fixture.'},
    stamp:()=>'made-up',read:() => watch.state.get('a').board,
    answer:async (_,card,text) => { sent.push([card.id,text]); return {state:'sent',say:'Sent'}; },
  };
  const cards = states.map((state,i) => ({ id:String(i+1), title:'Piece '+i, links:[], working:false,
    state:state === 'waiting' ? 'doing' : state, step:'Making', waiting:state === 'waiting' ? {text:'Which paper?'} : null }));
  watch.state.set('a',{project:{...f.project,name:'Kites',board},board:{cards,steps:['Making'],ideas:0}});
  const server = await serve(watch,{port:0});
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = 'http://127.0.0.1:'+server.address().port;
  const live = "document.querySelector('#live')?.textContent.startsWith('Up to date')";
  const open = async (route='/p/a',width=375,dark=false) => {
    const page = await browser.open(base+route,{width,dark});
    await page.until(live);
    const close = page.close;
    let closed = false;
    page.close = async () => { if (!closed) { closed = true; await close(); } };
    t.after(page.close);
    return page;
  };
  // Exercise the stop button and the actual media query even on a host
  // whose accessibility settings disable animation by default.
  const checkMotion = (minimum=0) => motionBrowser(page => page(375, false, async ({ call, evaluate, until }) => {
    await call('Page.navigate', { url: base+'/p/a' });
    await until(live);
    const moving = `document.getAnimations().some(a=>a.effect.getTiming().duration>=${minimum})`;
    assert.ok(await evaluate(moving));
    await evaluate("document.querySelector('#stop-motion').click()");
    assert.equal(await evaluate('document.getAnimations().length'),0);
    await evaluate("document.querySelector('#stop-motion').click()");
    assert.ok(await evaluate(moving));
    await call('Emulation.setEmulatedMedia', { features: media(false,true) });
    await until("document.documentElement.classList.contains('reduce-motion')");
    assert.equal(await evaluate('document.getAnimations().length'),0);
  }));
  return {...f,open,sent,watch,checkMotion};
}


// Deliberately include combinations the demo designer wouldn't choose.
// The seed in a failure reproduces the folder without storing a picture.
export function randomLook(number) {
  let seed = number*7919;
  function random() {
    seed = (Math.imul(seed ^ seed>>>15,1 | seed) + 0x6D2B79F5) >>> 0;
    return ((seed ^ seed>>>14) >>> 0)/4294967296;
  }
  const integer = limit => Math.floor(random()*limit);
  const pick = list => list[integer(list.length)];
  const hex = () => '#'+integer(0x1000000).toString(16).padStart(6,'0');
  const dots = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">'+
    Array.from({length:4},() => `<circle cx="${integer(40)}" cy="${integer(40)}" r="${4+integer(12)}" fill="${hex()}" opacity=".${1+integer(9)}"/>`).join('')+'</svg>';
  const keys = 'page panel ink soft link line top top-ink band band-ink accent done doing waiting todo planned'.split(' ');
  const colours = {};
  for (const mode of ['light','dark']) colours[mode] = Object.fromEntries(keys.filter(()=>random()<.6).map(k=>[k,hex()]));
  const settings = {colours,
    map:{shape:pick(['cells','tiles','wall','rack','comb','track']),label:pick(['none','number','title']),size:24+integer(41)},
    frames:pick('plain card print tape screen tag'.split(' ')), bands:['map','now','shipped','next'].filter(()=>random()<.4),
    type:{head:pick(['serif','rounded','mono','slab','narrow']),body:pick(['sans','serif','mono'])}};
  if (random()<.4) settings.backdrop = 'dots.svg';
  const rules = [];
  for (const word of 'h1 h2 h3 p small b a #title #about #pick'.split(' '))
    if (random()<.4) rules.push(`${word}{color:${hex()}}`);
  for (const box of ['h2','.slats i','.group','.cells','.pic','.shipped li']) {
    if (random()>=.6) continue;
    const bg = pick([`background-color:${hex()}`,`background-image:linear-gradient(${hex()},${hex()})`,
      'background-image:url(dots.svg)',`background-color:${hex()};background-image:url(dots.svg)`,`background-color:${hex()}80`]);
    const rule = `${bg};border-color:${hex()};border-radius:${integer(13)}px`;
    const shadow = random()<.5 ? `;box-shadow:${pick(['0px 0px 0px 4px','6px 6px 0px','2px 3px 5px'])} ${hex()}` : '';
    rules.push(box+'{'+rule+shadow+'}');
  }
  if (random()<.7) rules.push(`#map .c{border-radius:${pick([0,5,12,40])}px;box-shadow:${pick(['0px 0px 6px','0px 0px 0px 4px','3px 3px 0px'])} ${hex()}}`);
  // Preserve the original failing fixtures through seed 209.
  if (number>209) {
    const style = ['label','line','mark','plain'][(number-210)%4];
    settings.headings = {style,spacing:integer(3),tilt:integer(3),size:pick(['normal','large'])};
    settings.map.gap = pick(['close','normal','wide']);
    settings.map.cut = pick(['plain','slant']);
    if (style==='mark') settings.mark = 'dots.svg';
    if (style==='label' && !rules.some(s=>s.startsWith('h2{background')))
      rules.push('h2{background:'+hex()+';color:'+hex()+'}');
    for (const palette of Object.values(colours)) {
      palette.label = hex();
      palette.title = hex();
      palette.done = [palette.done || hex(),hex(),hex()];
    }
  }
  return {settings,dots,sheet:rules.join('\n')};
}

export function check(v, paper) {
  for (const [i, s] of states.entries()) {
    assert.ok(ratio(v[s + '-edge'], v[paper]) >= 3, s);
    assert.ok(ratio(v[s], v['on-' + s]) >= 4.5, s);
    for (const t of states.slice(0, i)) assert.ok(distance(v[s], v[t]) >= .15, s + '/' + t);
  }
  for (const word of ['ink', 'link', 'soft']) for (const bg of ['page', 'panel'])
    assert.ok(ratio(v[word], v[bg]) >= 4.5, word);
}

// Keep these combinations under pixel tests even when no example uses them.
const paint = {
  track: {
    colours: {"light":{"page":"#f2fbf8","top":"#b1e6dc","top-ink":"#142941","band":"#d6f4ed","band-ink":"#142941","line":"#99cbc7","ink":"#142941","done":"#00685f","doing":"#4355ac","waiting":"#ac350f"},"dark":{"page":"#0c1632","top":"#151b40","top-ink":"#fff6d7","band":"#172043","band-ink":"#fff6d7","line":"#55628a","done":"#66deca","doing":"#b09afa","waiting":"#ffb229","todo":"#66819a","planned":"#b4a79b"}},
    type: {"head":"serif","figures":"serif"},
    top: {"picture":"stripe.svg","dark":"stripe-dark.svg","height":320},
    mark: "circle.svg",
    map: {"shape":"track","size":52},
    drawings: {"done":"circle.svg","doing":"circle.svg","todo":"square.svg","planned":"square.svg"},
    frames: "print",
    bands: ["map"],
    words: {"map":"Overview","shipped":"Delivered","now":"Making","next":"Later"},
    sheet: `#map .cells { border-color: var(--line); border-radius: 12px }
#map .c { border-radius: 60% 60% 45% 45% }
#shipped-list .pic { border-radius: 2px }`,
  },
  tiles: {
    colours: {"light":{"page":"#fbf6ee","panel":"#ffffff","ink":"#382630","title":"#f6ac43","top":"#382630","top-ink":"#fbf6ee","band":"#ccecd9","band-ink":"#382630","accent":"#146452","done":"#146452","doing":"#62468a","waiting":"#ac3b19","line":"#c9b7a7"},"dark":{"title":"#f6ac43","page":"#251d26","ink":"#fbf6ee","panel":"#392d36","top":"#382630","top-ink":"#fbf6ee","band":"#163b32","band-ink":"#ccecd9","accent":"#f6ac43","done":"#96ddb8","doing":"#b19af5","waiting":"#ffaf52","planned":"#7c979f"}},
    headings: {"weight":900},
    type: {"head":"rounded","figures":"rounded"},
    top: {"picture":"stripe.svg","height":300},
    mark: "circle.svg",
    map: {"shape":"tiles","label":"title","size":58},
    words: {"map":"Overview","shipped":"Delivered","now":"Making","next":"Later"},
    frames: "tag",
    bands: ["now"],
    sheet: `#map .cells { border-color: #ac7143 }`,
  },
  wall: {
    colours: {"light":{"page":"#f5f3ff","panel":"#e8e6f7","ink":"#161728","title":"#83efcd","top":"#24253c","top-ink":"#f4f2fe","band":"#dedcf1","band-ink":"#161728","accent":"#654399","done":"#116455","doing":"#614097","waiting":"#9c4300"},"dark":{"title":"#83efcd","page":"#161728","panel":"#24253c","ink":"#f4f2fe","top":"#24253c","top-ink":"#f4f2fe","band":"#2a2b46","band-ink":"#f4f2fe","done":"#83efcd","doing":"#c8a7ff","waiting":"#ffd17a","planned":"#8897ab"}},
    headings: {"spacing":1},
    type: {"head":"mono","body":"mono","figures":"mono"},
    top: {"picture":"stripe.svg","height":290},
    mark: "circle.svg",
    map: {"shape":"wall","gap":"wide","label":"number","size":56},
    frames: "screen",
    bands: ["map"],
    words: {"map":"Overview","shipped":"Delivered","now":"Making","next":"Later"},
    sheet: `#map .c { box-shadow: 0px 0px 0px 4px var(--ink); border-radius: 0px }
#shipped-list .pic { border-radius: 9px }`,
  },
};

export function paintLook(dir, shape) {
  const { sheet, ...settings } = paint[shape];
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'look.json'), JSON.stringify(settings));
  fs.writeFileSync(path.join(dir, 'look.css'), sheet);
  const svg = (name, drawing) => fs.writeFileSync(path.join(dir, name + '.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">' + drawing + '</svg>');
  svg('circle', '<circle cx="20" cy="20" r="8" fill="#fff"/>');
  svg('square', '<rect x="10" y="10" width="20" height="20" fill="#fff"/>');
  for (const [name, fill] of [['stripe','#356'], ['stripe-dark','#ddd']])
    svg(name, '<path d="M0 0H40L0 40Z" fill="' + fill + '"/>');
}

export function paintBoards(dir) {
  return Object.keys(paint).map(shape => {
    const folder = path.join(dir, shape);
    paintLook(path.join(folder, '.agenttales/look'), shape);
    const cards = states.map((state, i) => ({ id:String(i+1), title:'Piece '+i,
      state:state === 'waiting' ? 'doing' : state, step:'Making', waiting:state === 'waiting' ? {text:'Which size?'} : null }));
    fs.writeFileSync(path.join(folder, 'agenttales.json'), JSON.stringify({ name:shape, steps:['Making'], cards }));
    return folder;
  });
}

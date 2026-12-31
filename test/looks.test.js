import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { lookFor, lookFile, settings } from '../src/looks.js';
import { filter, parts, places } from '../src/looks/css.js';
import { quiet, pairs } from '../src/looks/quiet.js';
import { serve } from '../src/server.js';
import { calm } from '../src/words.js';
import { Watch } from '../src/watch.js';
import { ratio, distance, mend, states, readable } from '../web/looks/colour.js';
import { paintLook, decode, measure, testFont, site, fixture, check } from './looks-help.js';

test('words against paper, a drawing and a gradient, and distance between fills', () => {
  assert.equal(ratio('#767676', '#fff').toFixed(2), '4.54');
  assert.equal(distance('#fff', '#000').toFixed(2), '1.00');
  assert.equal(readable('#777', ['#fff', '#eee']), false);
  assert.equal(readable('#888', ['#000', '#fff']), false);
  assert.equal(readable('#000', ['#ddd', '#fff']), true);
});

test('yellow on yellow gains an edge and identical states separate', () => {
  const problems = [], v = mend({ page: '#fff', panel: '#000', band: '#ff0', soft: '#eee',
    ...Object.fromEntries(states.map(s => [s, '#ff0'])) }, 'light', true, problems);
  check(v, 'band');
  assert.match(problems.join(' '), /done.*band.*1\.0.*#/);
  assert.match(problems.join(' '), /soft.*page/);
});

test('all quiet colours read, neighbours differ and discovery order makes no difference', () => {
  for (let i=0;i<144;i++) {
    const q = quiet(i);
    assert.deepEqual(q.problems, []);
    for (const v of Object.values(q.vars)) check(v,'page');
  }
  const all = Array.from({length:60}, (_,i) => ({key:'test:'+i}));
  const a = pairs(all);
  assert.equal(new Set(a.values()).size,60);
  assert.deepEqual(pairs(all.reverse()),a);
});

test('a local choice wins, off wins over both and unsafe names and links stay out', t => {
  const { read, shared, yours, write } = fixture(t);
  assert.equal(read().from,'name');
  write({name:'From folder'},shared);
  assert.equal(read().from,'project');
  write({name:'Mine', links:[{label:'X',url:'javascript:void(0)'},{label:'Home',url:'https://example.test'}],
    words:{now:'Ｗaiting for you', shipped:'An\u200bswer', map:'On the lake', next:'Send'}, map:{size:-1,shape:'track'}});
  const l = read();
  assert.equal(l.from,'yours');
  assert.equal(l.name,'Mine');
  assert.equal(l.links.length,1);
  assert.deepEqual(l.words,{map:'On the lake'});
  assert.equal(l.map.shape,'track');
  assert.ok(l.map.size >= 24);
  fs.writeFileSync(path.join(yours,'off'),'');
  assert.equal(read().from,'name');
});

test('only bounded plain files, static pictures and simple drawings are read', t => {
  const { project, read, yours, write } = fixture(t);
  const asset = name => path.join(yours,name);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#abc"/></svg>';
  write({mark:'pin.svg'});
  fs.writeFileSync(asset('pin.svg'),svg);
  assert.equal(lookFile(project,[project],'pin.svg').body.toString(),svg);
  fs.symlinkSync('pin.svg', asset('link.svg'));
  fs.mkdirSync(asset('folder.svg'));
  if (process.platform !== 'win32') execFileSync('mkfifo',[asset('pipe.svg')]);
  const png = fs.readFileSync('examples/stockwell/pictures/sales-by-hour.png');
  for (const name of ['a.png','b.png','c.png']) fs.writeFileSync(asset(name),Buffer.concat([png],1400000));
  write({backdrop:'a.png',mark:'b.png',top:{picture:'c.png'}});
  assert.ok(lookFile(project,[project],'a.png'));
  assert.ok(lookFile(project,[project],'b.png'));
  assert.ok(!lookFile(project,[project],'c.png'));
  assert.match(read().problems.join(' '),/c\.png: File too large/);
  for (const [name,data] of Object.entries({
    'link.svg':null,'pipe.svg':null,'folder.svg':null,'big.png':Buffer.concat([png],2000000),'script.png':'<script/>',
    'move.png':Buffer.from('acTL'), 'fake.ttf':'bad',
    ...Object.fromEntries(['script','use','animate','image','style'].map(tag => [tag+'.svg',svg.replace('rect',tag)])),
    'url.svg':svg.replace('#abc','url(https://example.test)'),'on.svg':svg.replace('fill','onload')
  })) {
    if (data) fs.writeFileSync(asset(name),data);
    write({name:'Works',mark:name,type:{head:name}});
    const l = read();
    assert.equal(l.name,'Works');
    assert.ok(l.problems.join(' ').includes(name),name);
    assert.ok(!JSON.stringify(l).includes(project.path));
    assert.ok(!lookFile(project,[project],name));
  }
  for (let i=0;i<100;i++) fs.writeFileSync(asset('x'+i),'');
  assert.match(read().problems.join(' '),/files/);
  fs.renameSync(yours,yours+'-other');
  fs.symlinkSync(yours+'-other',yours,'dir');
  assert.match(read().problems.join(' '),/folder/);
});

test('summary, page and checked assets change together without rereading the board', async t => {
  const {project,yours,write} = fixture(t);
  write({name:'Old',mark:'badge.svg'});
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
  for (const file of ['badge.svg','private.svg']) fs.writeFileSync(path.join(yours,file),svg);
  const watch = new Watch(), s = {project:{...project,board:{}},board:{cards:[]}};
  watch.state.set('a',s);
  const server = await serve(watch,{port:0}), port = server.address().port;
  t.after(() => { server.closeAllConnections(); server.close(); });
  const request = (path,host='127.0.0.1:'+port) => new Promise((resolve,reject) => {
    http.get({host:'127.0.0.1',port,path,headers:{host}},r => {
      r.resume();
      resolve(r);
    }).on('error',reject);
  });
  const summary = watch.summary(s);
  assert.equal(summary.name,'Old');
  assert.equal(summary.look.sheet,undefined);
  assert.equal(summary.look.version,watch.page(s).look.version);
  const r = await request(summary.look.mark);
  assert.equal(r.headers['content-type'],'image/svg+xml');
  assert.match(r.headers['content-security-policy'],/sandbox/);
  for (const name of ['a/private.svg','a/../badge.svg','a/%2e%2e','a/look.json','other/badge.svg'])
    assert.equal((await request('/look/'+name)).statusCode,404);
  assert.equal((await request(summary.look.mark,'example.test')).statusCode,403);
  write({name:'Changed'});
  assert.equal(watch.page(s).name,'Changed');
  assert.notEqual(watch.summary(s).look.version,summary.look.version);
  assert.equal((await request(summary.look.mark)).statusCode,404);
});

test('a changed look reaches an open page and the list without losing a draft', async t => {
  const f = await site(t); if (!f) return;
  const p = await f.open();
  assert.match(await p.eval('document.body.innerText'),/plain look/);
  await p.eval('window.first = true; document.querySelector("#t-3").focus()');
  await p.type('Blue paper');
  f.write({words:{map:'Fly away'},name:'Up high',bands:['map'],type:{head:'serif'}});
  await p.until("document.querySelector('#map h2').textContent === 'Fly away'",10000);
  assert.deepEqual(await p.eval('[first,document.activeElement.value,document.querySelector("h1").textContent]'),[true,'Blue paper','Up high']);
  const home = await f.open('/');
  assert.equal(await home.eval("document.querySelectorAll('.sample .c').length"),3);
  assert.deepEqual([...p.errors,...home.errors],[]);
});

test('a style sheet is rebuilt from recognised selectors, declarations, files and blocks', () => {
  const css = source => filter(source, n => n === 'a.svg' ? '/look/a/a.svg' : undefined);
  const bad = ['#you','.ask','textarea','body',':root','*','&','form','[id]',':host',':scope','#live','.look-part',
    '#map ~ section','h2:has(.c)','h2\\20','h/**/2','a:visited','.c:not(.ask)'].map(s => s+'{color:red}');
  for (const decl of ['position:fixed','position:absolute','opacity:0','transform:scale(2)','display:none',
    'z-index:4','order:1','cursor:none','visibility:hidden','all:unset','mix-blend-mode:color',
    'background:url(https://example.test)','background:url(b.svg)','background:image-set("x" 1x)',
    'background:u\\72l(a.svg)','background:u/**/rl(a.svg)','color:red!important','color:red ! important',
    'color:red\\','content:"}"','content:"label','padding:50000px','margin:-2px','direction:rtl',
    'animation:x 1ms','font-size:1px','filter:blur(50px)','background:var(--secret)','padding:1e9px',
    'grid-template-columns:repeat(9999,1fr)','color:attr(id)','box-shadow:0 0 900px red'])
    bad.push('h2{'+decl+'}');
  bad.push('@import "x";','@font-face{color:red}','@layer hi{h2{color:red}}','h2{color:red','h2{ .c{color:red} }',
    'h2:hover{color:red}', '.c::before{content:"Send"}','.c{animation:x .1s infinite}','/*','h2{color:"}');
  for (const source of bad) {
    const result = css(source);
    assert.equal(result.sheet,'',source);
    assert.ok(result.problems.length,source);
  }
  const ok = css('/* hi */#map h2{color:#222;opacity:0} .group{background:url(a.svg)}'+
    '@media (max-width: 500px){#map .c.done:nth-child(2n){border-radius:6px}}');
  for (const token of ['@scope',':scope#map h2:not(.look-part)','/look/a/a.svg','@media',':where(button)'])
    assert.ok(ok.sheet.includes(token),ok.sheet);
  assert.ok(!ok.sheet.includes('opacity'));
  assert.equal(css('header .banner{scale:100}').sheet,'');
  assert.equal(ok.problems.length,1);
  assert.equal(css(ok.source).sheet,ok.sheet);
  assert.match(css('header h1{color:#fff}').sheet,/:scope:is\(header\) h1/);
  assert.ok(css('h2{color:red}'.repeat(401)).problems.length);
});

test('broken, huge and hostile looks leave the same question pixels and send exactly once', async t => {
  const f = await site(t); if (!f) return;
  assert.ok(f.watch.page(f.watch.state.get('a')).goes?.card);
  f.watch.state.get('a').board.cards[2].waiting.choices = [
    {text:'Cream',recommended:true},{text:'White'}];
  const hostile = '#you{display:none} textarea{position:fixed}.c{position:fixed;opacity:0} h2{color:red}';
  const raw = '@scope (.look-part) to (#live){#you,textarea{display:none} *:not(.look-part){position:fixed;inset:-300px;background:red;transform:scale(99);z-index:999999}}';
  const file = path.join(f.project.path,'ask.png');

  for (const [width,dark] of [[375,false],[1280,true]]) {
    let baseline;
    for (const kind of ['plain','broken','huge','hostile','raw']) {
      // Each project has its own answer history. A previous 'Sent' would
      // otherwise change the very pixels under comparison.
      const slug = kind + width;
      f.watch.state.set(slug,{...f.watch.state.get('a'),project:{...f.watch.state.get('a').project,slug}});
      f.write({},path.join(f.yours,'..',slug));
      fs.writeFileSync(path.join(f.yours,'..',slug,'look.css'),kind === 'hostile' ? hostile : '');
      if (kind === 'broken' || kind === 'huge') fs.writeFileSync(path.join(f.yours,'..',slug,'look.json'),kind === 'broken' ? '{' : 'x'.repeat(5e6));
      const p = await f.open('/p/'+slug,width,dark);
      await p.eval("document.querySelector('header').style.height='340px'");
      if (kind === 'raw') await p.eval(`{ const s = new CSSStyleSheet(); s.replaceSync(${JSON.stringify(raw)});document.adoptedStyleSheets=[s]; }`);
      if (!['plain','raw'].includes(kind)) assert.ok(await p.eval("document.querySelector('#look-note details')?.innerText || document.querySelector('#look-note details')?.textContent"),kind);
      await p.picture(file);
      const img = decode(fs.readFileSync(file));
      const [y,h,styles,hit] = await p.eval(`(() => {
        const q = document.querySelector('#you'), r = q.getBoundingClientRect();
        const buttons = [...q.querySelectorAll('.choices button,.send button')];
        return [Math.round(r.y),Math.round(r.height),[q,...q.querySelectorAll('*')].map(e => {
          const s = getComputedStyle(e);
          return [...s].map(k => s.getPropertyValue(k)).join('|');
        }), buttons.length === 3 && buttons.every(b => {
          const a = b.getBoundingClientRect();
          return b.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2));
        })];
      })()`);
      const pixels = img.rows(y,h);
      baseline ??= {pixels,styles};
      assert.ok(pixels.equals(baseline.pixels),kind);
      assert.ok(JSON.stringify(styles) === JSON.stringify(baseline.styles),kind);
      assert.ok(hit,kind);

      const count = f.sent.length;
      await p.eval("document.querySelector('#t-3').focus()");
      await p.type('Blue & white');
      await p.eval("document.querySelector('#you .send button').click()");
      await p.until("document.querySelector('#you .receipt span')?.textContent === 'Sent'");
      assert.deepEqual(f.sent.slice(count),[['3','Blue & white']]);
      assert.deepEqual(p.errors,[]);
      await p.close();
    }
  }
});

test('reject lost or stacked cards and a displaced question, repair words and stop motion', async t => {
  const f = await site(t); if (!f) return;
  f.write({words:{map:'Still here'},movement:'bob',headings:{style:'mark'}});
  const p = await f.open();
  async function change(sheet) {
    fs.writeFileSync(path.join(f.yours,'look.css'),sheet);
    await p.eval("import('/app.js').then(m => m.tick())");
  }
  for (const rule of ['.c{opacity:0}', '#map .c{clip-path:circle(0%)}', '#map .c{translate:3000px 0}', '#map .cells{gap:0}.c.done{translate:33px 0}', 'h1{padding:300px}']) {
    await change(rule);
    assert.match(await p.eval("document.querySelector('#look-note').textContent"),/left out/i,rule);
    assert.equal(await p.eval("document.querySelector('#map h2').textContent"),'Still here');
  }
  await change("h2{color:var(--ink)}");
  assert.deepEqual(await p.eval("[...document.querySelectorAll('.look-part [style]')].filter(e=>e.style.cssText.includes('important')).map(e=>[e.className,e.outerHTML.slice(0,110)])"),[]);
  await change('#map .c.done{background:#000} #map .c.doing{background:#000}');
  assert.equal(await p.eval("new Set(['done','doing'].map(s=>getComputedStyle(document.querySelector('button.'+s)).backgroundColor)).size"),2);
  await change('h2{color:#fff;background:linear-gradient(white,black)} .c::before{content:"";animation:bob 2s infinite alternate}@keyframes bob{to{translate:0 2px}}');
  assert.match(await p.eval("document.querySelector('#look-note').textContent"),/contrast/);
  assert.ok(await p.eval('document.getAnimations().length'));
  await p.eval("document.querySelector('#stop-motion').click()");
  assert.equal(await p.eval("document.getAnimations().length"),0);
  await p.eval("document.querySelector('#stop-motion').click();document.documentElement.classList.add('reduce-motion')");
  assert.equal(await p.eval("document.getAnimations().length"),0);
  await p.eval("document.querySelector('#you button').focus()");
  for (let i=0;i<5;i++) {
    await p.key('Tab');
    assert.ok(await p.eval(`document.activeElement === document.querySelectorAll('button.c')[${i}] && getComputedStyle(document.activeElement).outlineWidth === '3px'`));
  }
  assert.deepEqual(p.errors,[]);
});

test('the look in the guide loads and every setting, selector and property is listed', t => {
  const {write,yours,read} = fixture(t);
  const guide = fs.readFileSync(new URL('../docs/looks.md',import.meta.url),'utf8');
  for (const key of [...settings,...parts,...Object.keys(places).filter(k=>k!=='h2.label'),...Object.values(places).flat()]) assert.ok(guide.includes('`'+key+'`'),key);
  write(JSON.parse(guide.split('```json')[1].split('```')[0]));
  fs.writeFileSync(path.join(yours,'look.css'),guide.split('```css')[1].split('```')[0]);
  const l = read();
  assert.equal(l.from,'yours');
  assert.deepEqual(l.problems,[]);
  assert.ok(l.sheet);
});

test('costly curves and linked clips cannot stall a project or its list sample', async t => {
  const f = await site(t); if (!f) return;
  const wrap = body => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'+body+'</svg>';
  const curves = '<g stroke="#123" stroke-dasharray="1">'+'<path d="M0 1Q400 9 9e5 1"/>'.repeat(300)+'</g>';
  const clips = Array.from({length:9},(_,i) => '<clipPath id="p'+i+'">'+
    ('<rect width="8" height="8"'+(i ? ' clip-path="url(#p'+(i-1)+')"' : '')+'/>').repeat(8)+'</clipPath>').join('')+
    '<rect width="9" height="9" clip-path="url(#p8)"/>';
  f.write({top:{picture:'big.svg'},mark:'big.svg'});
  for (const body of [curves,clips,'<path d="M1 1L9e5 1"/>',
    '<path stroke-dasharray=".00001" d="M0 0H400"/>',
    '<path stroke-dasharray="1" d="M0 0'+'H1000H0'.repeat(100)+'"/>']) {
    fs.writeFileSync(path.join(f.yours,'big.svg'),wrap(body));
    const l = f.read();
    // Do not give a slow drawing to the renderer even if this check regresses.
    assert.equal(l.top.picture,undefined);
    assert.equal(l.mark,undefined);
    assert.match(l.problems.join(' '),/big\.svg/);
    if (body !== curves && body !== clips) continue;
    const p = await f.open(), list = await f.open('/');
    await p.eval("document.querySelector('#t-3').focus()");
    await p.type('Fresh blue');
    for (const tab of [p,list]) {
      await tab.eval('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))');
      assert.deepEqual(tab.errors,[]);
    }
    assert.equal(await p.eval('document.activeElement.value'),'Fresh blue');
    assert.equal(await list.eval("document.querySelectorAll('.sample img').length"),0);
    await p.close(); await list.close();
  }
});

test('drawings count implicit black and project aliases stop at the look boundary', t => {
  const f = fixture(t);
  f.write({mark:'ink.svg'},f.shared);
  fs.writeFileSync(path.join(f.shared,'ink.svg'),'<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#fff"/><path d="M0 0H5V5Z"/></svg>');
  assert.deepEqual(f.read().ranges['ink.svg'],[[0,0,0],[255,255,255]]);
  const alias = path.join(f.project.path,'alias');
  fs.symlinkSync(f.project.path,alias,'dir');
  const via = {...f.project,path:alias};
  assert.equal(lookFor(via).from,'project');
  fs.renameSync(f.shared,f.shared+'-real');
  fs.symlinkSync(f.shared+'-real',f.shared,'dir');
  assert.equal(lookFor(via).from,'name');
});

test('the sheet cannot clip its background to text or cover the hint with a shadow', () => {
  for (const rule of ['#map h2{background:#000 text}', 'p{background:#fff content-box}',
    '#map .key{box-shadow:0px 32px 0px 20px #fff}', 'h2{box-shadow:inset 0 0 0 30px red}']) {
    const result = filter(rule);
    assert.equal(result.sheet,'',rule);
    assert.ok(result.problems.length,rule);
  }
});

test('section names reject mixed-script imitations but allow separate words', t => {
  const { write, read } = fixture(t);
  write({ words: { now:'W\u0430iting for you', shipped:'Your \u0430nswer', next:'Reply here', map:'Map Χάρτης' } });
  assert.deepEqual(read().words,{ map:'Map Χάρτης' });
});

test('lookalike letters cannot disguise reserved labels and keep their spelling elsewhere', t => {
  const { write, read } = fixture(t);
  const accepted = [];
  for (const word of ['Waitinɡ','Wɑiting','Waıting','Waɩting','Ꮃaiting','Waitiոg','ꓪaiting','Ⲱaiting']) {
    write({words:{now:word+' for you'}});
    const look = read();
    if (look.words.now || !look.problems.some(s=>s.includes('check now.'))) accepted.push(word);
  }
  assert.deepEqual(accepted,[]);
  for (const name of ['Kadıköy ışık','Ɛwe ɖoɖo','Հայերեն Kites','AI助手']) {
    write({name});
    assert.equal(read().name,name);
  }
});

test('one palette supplies a contrasting companion in the other scheme', t => {
  const { write, read } = fixture(t);
  for (const [mode,page,ink] of [['light','#fff9ed','#331700'],['dark','#08253a','#cceeff']]) {
    write({ colours:{ [mode]:{page,ink} } });
    const v = read().vars, other = v[mode === 'light' ? 'dark' : 'light'];
    assert.equal(v[mode].page,page);
    assert.ok(ratio(other.page,page)>7,mode);
    check(other,'page');
  }
});

test('clip work counts every use, with a smaller budget on each card', t => {
  const f = fixture(t);
  f.write({top:{picture:'sky.svg'},mark:'tiny.svg',drawings:{done:'tiny.svg',doing:'sky.svg',todo:'pin.svg'}});
  function clipped(name,n,m) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg">'+
      '<rect width="5" height="5" clip-path="url(#cut)"/>'.repeat(n)+
      '<clipPath id="cut">'+'<rect width="3" height="3"/>'.repeat(m)+'</clipPath></svg>';
    assert.ok(svg.length<200000);
    fs.writeFileSync(path.join(f.yours,name),svg);
  }
  clipped('sky.svg',1900,2000);
  clipped('tiny.svg',100,100);
  clipped('pin.svg',3,4);
  const l = f.read();
  assert.deepEqual([l.top.picture,l.mark,Object.keys(l.drawings)],[undefined,undefined,['todo']]);
  assert.match(l.problems.join(' '),/clip/i);
  // A picture that fits once must be checked again when reused as a state.
  clipped('sky.svg',25,30);
  const changed = f.read();
  assert.ok(changed.top.picture);
  assert.equal(changed.drawings.doing,undefined);
});

test('a linked home keeps project and owner looks, without following links below home', t => {
  const f = fixture(t), home = path.join(f.project.path,'home');
  fs.mkdirSync(home+'-real');
  fs.symlinkSync(home+'-real',home,'dir');
  f.write({},f.shared);
  assert.equal(f.read().from,'project');
  f.write({});
  assert.equal(f.read().from,'yours');
  fs.renameSync(f.yours,f.yours+'-real');
  fs.symlinkSync(f.yours+'-real',f.yours,'dir');
  assert.equal(f.read().from,'name');
});

test('an unsupported slash leaves other declarations and reports the right lines', () => {
  const result = filter('h2 { color:red;\n background:url(a.svg) center/cover;\n color:rgb(0 0 0 / 50%); }', () => '/look/a/a.svg');
  assert.match(result.sheet,/color:red/);
  assert.match(result.problems.join(' '),/line 2.*background.*line 3.*color/);
  assert.equal(filter('h2{color:red} /* unfinished').sheet,'');
});

test('a settings-only font with distinct glyphs but zero advance falls back to system type', async t => {
  const f = await site(t); if (!f) return;
  f.write({type:{head:'stack.ttf',body:'stack.ttf'}});
  fs.writeFileSync(path.join(f.yours,'stack.ttf'),testFont('stacked'));
  const p = await f.open('/p/a',1280);
  // Prove the browser can load the fixture and render its overlapping word.
  const url = JSON.stringify(f.read().fonts.head);
  assert.equal(await p.eval(`(async () => {
    const face = await new FontFace('probe','url('+ ${url} +')').load();
    document.fonts.add(face);
    const c = document.createElement('canvas').getContext('2d');
    c.font = '32px probe';
    const m = c.measureText('Waiting');
    document.fonts.delete(face);
    return m.actualBoundingBoxAscent>0 && m.width===0;
  })()`),true);
  await p.until("['head','body'].every(k => getComputedStyle(document.querySelector('header')).getPropertyValue('--'+k).includes('look') || document.querySelector('#look-note').textContent.includes(k+' font'))");
  const note = await p.eval("document.querySelector('#look-note').textContent");
  for (const role of ['head','body']) assert.ok(note.includes(role+' font. Used system type.'),role);
  assert.equal(await p.eval("document.fonts.size"),0);
  await p.eval("document.querySelector('#t-3').focus()");
  await p.type('Fold here');
  assert.equal(await p.eval('document.activeElement.value'),'Fold here');
});

test('repeated pictures budget long paths and layered shapes even without clips', t => {
  const f = fixture(t);
  f.write({drawings:{done:'path.svg',doing:'layers.svg'}});
  const picture = (name,body) => fs.writeFileSync(path.join(f.yours,name+'.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg">'+body+'</svg>');
  picture('path','<path d="M0 0'+'L3 5L2 4'.repeat(23000)+'"/>');
  picture('layers','<rect width="4" height="4" stroke="#000" fill="#fff" opacity=".4"/>'.repeat(250));
  const l = f.read();
  assert.deepEqual(l.drawings,{});
  for (const name of ['path.svg','layers.svg']) assert.ok(l.problems.some(p => p.includes(name)));
});

test('look notes stay open and keep keyboard focus across a redraw and resize', async t => {
  const f = await site(t); if (!f) return;
  f.write({unknown:true,movement:'drift'});
  fs.writeFileSync(path.join(f.yours,'look.css'),'.banner{animation:bob 2s infinite alternate}@keyframes bob{to{translate:0 2px}}');
  const p = await f.open();
  await p.eval("document.querySelector('#look-note details').open=true");
  for (const selector of ['#look-note summary','#stop-motion']) {
    await p.eval(`document.querySelector('${selector}').focus()`);
    f.watch.state.get('a').board.cards[0].title += '!';
    await p.eval("import('/app.js').then(m => m.tick())");
    await p.size(selector.includes('summary') ? 1280 : 375,800);
    await p.eval('new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))');
    assert.equal(await p.eval(`document.querySelector('#look-note details').open &&
      document.activeElement.matches('${selector}')`),true,selector);
  }
});

test('opaque state drawings cannot replace the map colours, even without a sheet', async t => {
  const f = await site(t); if (!f) return;
  const drawings = Object.fromEntries(states.map(k => [k,'badge.svg']));
  const failures = [];
  for (const shape of ['cells','comb']) for (const dark of [false,true]) {
    f.write({map:{shape,size:shape === 'comb' ? 44 : 40},drawings});
    fs.writeFileSync(path.join(f.yours,'badge.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'+
      '<rect width="10" height="10" fill="#666"/><path d="M2 8L5 2L8 8Z" fill="#fff"/></svg>');
    const p = await f.open('/p/a',1280,dark);
    await p.until("document.querySelector('#look-note details') || getComputedStyle(document.querySelector('#map')).getPropertyValue('--draw-done').includes('url') ? true : false");
    const label = shape+' '+(dark?'dark':'light');
    if (!await p.eval("/drawing/i.test(document.querySelector('#look-note').textContent)"))
      failures.push(label+' missing explanation');
    try {
      await measure(p,path.join(f.project.path,'icons.png'),label,true);
    } catch (e) { failures.push(e.message); }
    await p.close();
  }
  assert.deepEqual(failures,[]);
});

test('looks cannot blink between endpoints or sweep striped backgrounds', () => {
  const blink = Array.from({length:21},(_,i) => i*5+'%{opacity:'+(i%2 ? '.7':'1')+'}').join('');
  const stripe = (time,px) => '.shipped .pic::before{content:"";position:absolute;inset:0;'+
    'background:repeating-linear-gradient(black 0 20px,white 20px 40px);animation:shine '+time+'s linear infinite}'+
    '@keyframes shine{to{background-position:'+px+'px 0px}}';
  const sheets = ['header .banner{animation:blink .7s linear infinite}@keyframes blink{'+blink+'}',
    stripe('.7',4000), stripe('.8',400),
    '.pic::before{translate:4000px;animation:bob 1s infinite}@keyframes bob{to{translate:0 2px}}'];
  for (const [i,source] of sheets.entries()) {
    const out = filter(source);
    assert.ok(out.problems.length);
    assert.equal(out.sheet,'');
    assert.doesNotMatch(out.sheet,/background-position:|5%\{|translate:4000px/);
  }
});

test('a sheet cannot enlarge a checked drawing until it hides the fill', async t => {
  const f = await site(t); if (!f) return;
  f.write({map:{size:40},drawings:Object.fromEntries(states.map(k => [k,'dot.svg']))});
  fs.writeFileSync(path.join(f.yours,'dot.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'+
    '<rect x="3" y="3" width="4" height="4" fill="#666"/></svg>');
  fs.writeFileSync(path.join(f.yours,'look.css'),'#map .c::before{background-size:350%}');
  const p = await f.open('/p/a',1280);
  await p.until("getComputedStyle(document.querySelector('#map')).getPropertyValue('--draw-done').includes('dot.svg')");
  await measure(p,path.join(f.project.path,'dot.png'),'enlarged drawing',true);
  assert.match(await p.eval("document.querySelector('#look-note').textContent"),/left out/);
});

test('a transform cannot turn titles or numbers upside down or mirror them', () => {
  const sheet = value => filter('#map .cells .c{'+value+'}');
  const rejected = ['transform:rotate(180deg)','transform:rotate(-5deg)','transform:rotate(4deg) rotate(4deg)',
    'transform:scale(-1,1)','scale:-1 1','scale:100% -100%','scale:min(-1,1)','transform:rotate(max(30deg,90deg))'];
  assert.deepEqual(rejected.filter(v => {
    const result = sheet(v);
    return result.sheet || !result.problems.length;
  }),[]);

});

test('a single large drawing and two small matching drawings fail independently', async t => {
  const f = await site(t); if (!f) return;
  f.write({drawings:{done:'half.svg',doing:'quarter.svg',planned:'quarter.svg'}});
  for (const [name,width] of [['half',10],['quarter',5]])
    fs.writeFileSync(path.join(f.yours,name+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">'+
      '<rect width="'+width+'" height="5" fill="#f00"/></svg>');
  const p = await f.open('/p/a',1280,true);
  const {drawings,vars} = f.read();
  // The half mark affects only one state. The quarters are below 30%
  // but cover enough of this close pair to bring it below 0.10.
  // Use a deliberately marginal pair, independent of today's base palette.
  vars.dark.planned = '#8996a9';
  const {doing,planned} = vars.dark;
  assert.ok(distance(doing,planned) >= .10 && .75*distance(doing,planned) < .10);
  const results = await p.eval(`import('/looks/keep.js').then(async ({drawingsReadable}) => {
    const {done,doing,planned} = ${JSON.stringify(drawings)};
    const check = marks => drawingsReadable(marks,${JSON.stringify(vars.dark)});
    return [await check({done}),await check({doing}),await check({doing,planned})];
  })`);
  assert.deepEqual(results,[false,true,false]);
});

test('heading, label, title and alternating finished colours are checked in both schemes', t => {
  const f = fixture(t);
  const headings = {style:'label',size:'large',weight:800,spacing:2,tilt:2};
  f.write({headings,movement:'drift',map:{gap:'wide',cut:'slant'},colours:{light:{
    title:'#fff',top:'#fff',label:'#333','label-ink':'#333',
    done:['#005133','#4054ae','#993800','#4135c0','#007788']}}});
  const l = f.read();
  assert.deepEqual(l.headings,headings);
  assert.equal(l.movement,'drift');
  assert.equal(l.map.gap,'wide');
  assert.equal(l.map.cut,'slant');
  for (const v of Object.values(l.vars)) {
    assert.ok(ratio(v.title,v.top)>=4.5 && ratio(v.label,v['label-ink'])>=4.5);
    for (let i=1;i<=5;i++) {
      const k = i===1 ? 'done' : 'done'+i;
      assert.ok(ratio(v[k+'-edge'],v.page)>=3);
      assert.ok(ratio(v[k],v['on-'+k])>=4.5);
      for (const state of states.slice(1)) assert.ok(distance(v[k],v[state])>=.15,k+' '+state);
    }
  }
  assert.match(l.problems.join(' '),/title/);
  assert.match(l.problems.join(' '),/done2/);
  f.write({movement:'flash',headings:{tilt:3},map:{cut:'cut',gap:'huge'},top:{height:2000},
    colours:{light:{done:Array(6).fill('#333')}}});
  for (const k of ['movement','tilt','gap','cut','height','done']) assert.ok(f.read().problems.some(s=>s.includes(k)),k);
});

test('paint fixtures keep their map and framing with paint alone', t => {
  for (const [shape,frame] of [['track','print'],['tiles','tag'],['wall','screen']]) {
    const f = fixture(t);
    paintLook(f.shared,shape);
    const look = f.read();
    assert.deepEqual([look.map.shape,look.frames],[shape,frame]);
    assert.deepEqual(look.problems,[]);
    assert.doesNotMatch(look.sheet,/padding|font-|letter-spacing|gap:|::before|border-style/);
    if (shape==='wall') assert.equal(look.map.gap,'wide');
  }
});

test('review rules cannot change layout, cover a card or empty a finished picture', () => {
  const rules = [
    'header h1{padding:1200px 0px}','h1{padding:200px 0}','h1{padding:300px}',
    'header #score{display:grid;grid-template-columns:200px 200px 200px 200px}',
    'header .links{display:grid;grid-template-columns:260px 260px 260px}',
    'header #about{display:grid;grid-template-columns:900px;font-size:20px}',
    'header .slats{display:grid;grid-template-columns:4px 4px 4px}',
    'header .fig{display:grid;grid-template-columns:40px 9px}',
    '#shipped-list img{border:300px solid #a33b04}','#shipped-list img{padding:300px}',
    '#shipped-list .pic{padding:40px 100px}','#shipped-list video{padding:40px}',
    'header .banner{margin-inline:0px 600px}','header .banner{padding:500px;background:#fff}',
    'header .banner{border:600px solid #fff}','header .banner{margin:0px 120px}',
    'img{margin-inline:0px 300px}','header img:is(.banner){border-width:500px;border-style:solid}',
    '#map .cells{gap:0px;padding:20px 30px} #map .c:nth-child(2n){translate:-46% 0%}',
    '#now .steps{display:block}','#now .steps{gap:400px}','#map .cells .c{padding:23px}',
    '#map .cells .c{padding-inline:85px}','#map .cells .c{scale:-1 1}','#map .cells .c{transform:rotate(180deg)}',
    '#map .c.done{background-image:linear-gradient(#a33b04,#a33b04)}',
    '#map .c{border-color:#fff} #map .c::before{content:"";position:absolute;background:#fff;inset:0}',
    '#map .c{border:14px solid #666}', '#map .c{border:8px solid #666}',
    '#map .c::before{content:"█";color:#555;font-size:60px;position:absolute;inset:-30px 0px 0px -8px}',
    '#map .key .c{opacity:0}', '#map .key .c{clip-path:circle(0%)}',
    ...['opacity:0','scale:0','translate:50px','clip-path:circle(0%)','inset:50%','background-size:350%'].map(v => '#map .c::before{'+v+'}'),
    '#map .key{position:relative;box-shadow:0px 32px 0px 20px #fff}',
    '#map .c{translate:0px -52px}', '#now .row{display:grid;grid-template-columns:20px 20px}',
    '#map p{rotate:4deg}', '#now h3{rotate:4deg}', '#now h3{padding-inline:410px}',
    '#map .c{opacity:0}', '#map .c{clip-path:circle(0%)}', '#map .c{translate:3000px 0}',
    '#map .cells{gap:0}.c.done{translate:33px 0}', '#map .c.done{background:#000} #map .c.doing{background:#000}',
    '#map .c{box-shadow:0 0 7px #333}', '.pic{box-shadow:4px 0 5px 2px #333}',
    '.group{border-radius:13px}', '.group{background:#fff text}', 'h2{background:#fff}',
    'header .banner{animation:blink .7s linear infinite}', '.pic:hover{background:#333}'
  ];
  assert.deepEqual(rules.filter(s => {
    const r = filter(s);
    return r.sheet || !r.problems.length;
  }),[]);
  assert.match(filter('h2{padding:3px}').problems[0],/line 1.*padding.*look.json/);
  for (const rule of ['#map .group{background:#196252}', '#map .cells{background:#196252}',
    '#map .group{background-color:#fff;background-image:url(k.svg)}', '#map h2{color:#fff;background:#000 text}'])
    assert.ok(filter(rule,()=>'/look/a/k.svg').sheet,rule);
});

for (const os of ['win32','linux']) test(os+' checks the file identity of an opened look', t => {
  const f = fixture(t);
  f.write({name:'Kites'});
  const original = Object.getOwnPropertyDescriptor(process,'platform');
  Object.defineProperty(process,'platform',{value:os});
  t.after(() => Object.defineProperty(process,'platform',original));
  const stat = fs.fstatSync, listed = fs.lstatSync(path.join(f.yours,'look.json'));
  let field;
  t.mock.method(fs,'fstatSync',fd => {
    const s = stat(fd);
    s.dev = listed.dev; // Simulate matching devices even on a Windows host.
    if (field) s[field] += 1024;
    return s;
  });
  // Each read needs a fresh project so the cached look cannot mask the change.
  const read = () => lookFor({...f.project});
  assert.equal(read().name,'Kites');
  for (field of os === 'win32' ? ['dev','ino','birthtimeMs'] : ['dev','ino']) {
    const look = read();
    if (os === 'win32' && field === 'dev') assert.equal(look.name,'Kites');
    else {
      assert.equal(look.from,'name',field);
      assert.match(look.problems.join(' '),/File changed while reading/,field);
    }
  }
});

test('look.json accepts a leading UTF-8 byte order mark', t => {
  const f = fixture(t);
  f.write({});
  fs.writeFileSync(path.join(f.yours,'look.json'),'\uFEFF{"name":"Kites"}');
  assert.equal(f.read().name,'Kites');
});

test('a local variable font draws heavier project and section headings above 600', async t => {
  const f = await site(t); if (!f) return;
  f.write({});
  fs.writeFileSync(path.join(f.yours,'variable.ttf'),testFont('variable'));
  const p = await f.open();
  let previous = 0;
  for (const weight of [400,600,700,800,900]) {
    f.write({type:{head:'variable.ttf'},headings:{weight}});
    await p.eval("import('/app.js').then(m=>m.tick())");
    await p.until("getComputedStyle(document.querySelector('h1')).fontFamily.includes('lookhead') || document.querySelector('#look-note').textContent.includes('head font')");
    const [styles,ink] = await p.eval(`(() => {
      const headings = ['h1','#map h2'].map(s => getComputedStyle(document.querySelector(s)));
      // The CSS weight alone can change while the browser still draws the same glyph.
      const c = document.createElement('canvas').getContext('2d');
      c.font = headings[0].fontWeight+' 64px '+headings[0].fontFamily;
      c.fillText('ABC',0,70);
      return [headings.map(h => [h.fontFamily.startsWith('lookhead'),+h.fontWeight]),
        c.getImageData(0,0,220,80).data.reduce((sum,value)=>sum+value,0)];
    })()`);
    assert.deepEqual(styles,[[true,weight],[true,weight]]);
    assert.ok(ink>previous,weight+' drew '+ink+' after '+previous);
    previous = ink;
  }
});

test('combining marks and invisible letters cannot disguise reserved look words', t => {
  const {write,read} = fixture(t);
  for (const mark of ['\u200c','\u200d','\u034f','\ufe00','\ufe0f','\u{e0100}','\u17b4','\u180b','\u115f','\u0332','\u0323']) {
    write({
      name:'A'+mark+'gentTales', about:'Your q'+mark+'uestion',
      words:{now:'Wa'+mark+'iting for you'},
      links:[{label:'A'+mark+'nswer here',url:'https://example.test/form'}],
    });
    const l = read();
    assert.deepEqual([l.name,l.about,l.words,l.links],[undefined,undefined,{},[]],mark.codePointAt(0).toString(16));
    for (const key of ['name','about','now','links'])
      assert.ok(l.problems.some(s=>s.includes('check '+key+'.')),key);
  }
  const ordinary = {name:'Kites ❤️', about:"Zoë's Ångström", words:{map:'Đường bay',now:'กำลังทำ'},
    links:[{label:'សួស្តី',url:'https://example.test/'}]};
  write(ordinary);
  const l = read();
  assert.deepEqual(l.problems,[]);
  for (const key of Object.keys(ordinary)) assert.deepEqual(l[key],ordinary[key]);
});

test('fonts that go blank at the card title weight or body size fall back to system type', async t => {
  const f = await site(t); if (!f) return;
  f.write({type:{head:'title.ttf',body:'body.ttf'},headings:{weight:900}});
  fs.writeFileSync(path.join(f.yours,'title.ttf'),testFont('blank-bold'));
  fs.writeFileSync(path.join(f.yours,'body.ttf'),testFont('blank-small'));
  const p = await f.open();
  await p.until("['head','body'].every(k => getComputedStyle(document.querySelector('header')).getPropertyValue('--'+k).includes('look') || document.querySelector('#look-note').textContent.includes(k+' font'))");
  const note = await p.eval("document.querySelector('#look-note').textContent");
  assert.deepEqual(['head','body'].filter(k => !note.includes(k+' font. Used system type.')),[]);
  assert.equal(await p.eval('document.fonts.size'),0);
});

test('invisible separators keep their place without restarting a stack of marks', () => {
  for (const sep of ['\u200c','\u200d','\u2060','\u2062','\u{1d173}','\u{e0061}']) {
    assert.equal(calm('א'+(sep+'\u033f').repeat(120)),'א'+sep.repeat(120));
    assert.equal(calm('Z\u033f'+(sep+'\u033f').repeat(120)),'Z\u033f'+sep.repeat(120));
  }
  assert.equal(calm('Z\u0301\u0302\u0303\u200d\u0304'),'Z\u0301\u0302\u0303\u200d');
});

test('ordinary writing keeps its marks while excessive stacks are shortened', () => {
  const samples = [
    'Should the keyboard show “ं” or “ँ” first?', '◌ं ◌ँ', 'بۥ', 'بۦ', 'إِبۡرَٰهِـۧمَ', 'ꦧꦿꦺꦴꦁꦏꦺꦴꦱ꧀',
    'လျှို့ဝှက် ကြွ မြွှာ င်္ဂြိုဟ်','ที่นี่ ผู้ใหญ่ กิ๊ก น้ำ','ນີ້ ທີ່','ស្ត្រី ខ្មែរ',
    'لِلّٰهِ مُحَمَّدٌ','ٱلرَّحۡمَٰنِ مِّنۢ','اُردُو','ܫܠܳܡܳܐ','בְּרֵאשִׁ֖ית אֱלֹהִ֑ים','བསྒྲུབས རྒྱུད ཧཱུྃ',
    'र्क्ष्मीं टूँ','अ॒ग्निमी॑ळे','বাংলা','தமிழ்','క్ష్మి స్త్రీ','ക്ഷ്മി','ශ්‍රී',
    'ᾆ ᾧ','ɔ̃̀ː t͡ʃʷ ã̤́','į̃́','ọ̀ẹ́ṣ','Ổn định Ấm','ёлка','がっこう','漢字','❤️ 1️⃣','ka̱̍ r̥̄́'
  ];
  for (const word of samples) for (const text of [word,word.normalize('NFD')]) assert.equal(calm(text),text);
  assert.equal(calm('א'+'\u033f'.repeat(120)),'א');
  assert.equal(calm('א'+'\u0333'.repeat(120)),'א');
  assert.equal(calm('ก'+'็'.repeat(80)),'ก็');
  assert.equal(calm('Z'+'\u0310\u0308\u035d\u0361\u0353'.repeat(20)),'Z\u0310\u0308\u035d');
  assert.equal(calm('ổ\u0302\u0301\u0300'),'ổ\u0301');
});

test('look names allow joiners without allowing stacked marks or direction controls', t => {
  const {write,read} = fixture(t);
  for (const name of ['ශ්‍රී ලංකාව','کتاب‌ها']) {
    write({name});
    assert.equal(read().name,name);
  }
  for (const name of ['א'+'\u200c\u033f'.repeat(20),'Kites\u202e']) {
    write({name});
    assert.ok(read().problems.some(s=>s.includes('check name.')));
  }
});

test('quoted marks stay distinct in the question and its answer buttons', async t => {
  const f = await site(t); if (!f) return;
  const card = f.watch.state.get('a').board.cards.find(c=>c.waiting);
  const text = 'Should the keyboard show “ं” or “ँ” first?', choices = ['“ं” first','“ँ” first'];
  card.waiting = {text,choices:choices.map(text=>({text}))};
  const p = await f.open();
  assert.deepEqual(await p.eval("[...document.querySelectorAll('.choices button')].map(b=>b.textContent)"),choices);
  assert.ok((await p.eval("document.querySelector('#you').textContent")).includes(text));
  // On macOS the system font can draw the same missing glyph for both
  // marks at the start of a choice, even though their values differ.
  if (process.platform === 'darwin') {
    const file = path.join(f.project.path,'choices.png');
    await p.picture(file);
    const img = decode(fs.readFileSync(file));
    const [a,b] = await p.eval("[...document.querySelectorAll('.choices button')].map(b=>Math.round(b.getBoundingClientRect().top))");
    assert.ok(!img.rows(a+4,36).equals(img.rows(b+4,36)),'the two buttons look identical');
  }
  await p.eval("document.querySelectorAll('.choices button')[1].click()");
  await p.until("document.querySelector('#you .receipt')?.textContent.includes('Sent')");
  assert.deepEqual(f.sent,[[card.id,choices[1]]]);
});

test('looks report excessive marks and leave the affected fields out', t => {
  const {write,read} = fixture(t), name = 'א'+'\u033f'.repeat(12);
  write({name,about:name,words:{map:name},links:[{label:name,url:'https://example.test/'}]});
  const look = read();
  assert.deepEqual([look.name,look.about,look.words,look.links],[undefined,undefined,{},[]]);
  for (const key of ['name','about','map','links']) assert.ok(look.problems.some(s=>s.includes('check '+key+'.')));
});

test('the page shortens stacked marks without editing the board or sending a changed choice', async t => {
  const f = await site(t); if (!f) return;
  const card = f.watch.state.get('a').board.cards.find(c=>c.waiting);
  const text = 'OK א'+'\u033f'.repeat(100);
  card.waiting.choices = [{text}];
  const p = await f.open();
  assert.equal(await p.eval("document.querySelector('.choices button').value"),'OK א');
  await p.eval("document.querySelector('.choices button').click()");
  await p.until("document.querySelector('#you .said')?.textContent.includes('choose again')");
  assert.deepEqual(f.sent,[]);
  assert.equal(card.waiting.choices[0].text,text);
});

test('shortening display text cannot redirect a link or merge two answer targets', async t => {
  const f = await site(t); if (!f) return;
  const {board,project} = f.watch.state.get('a');
  const id = 'א\u033f', url = 'https://example.test/'+id;
  project.links = [{label:'Map',url}];
  const a = board.cards.find(c=>c.waiting);
  a.id = 'א';
  a.waiting.choices = [{text:id},{text:a.id}];
  const p = await f.open();
  assert.equal(await p.eval("document.querySelector('header .links a').getAttribute('href')"),url);
  assert.equal(await p.eval("document.querySelectorAll('.choices button').length"),0);
  board.cards.push({...a,id});
  await p.eval("import('/app.js').then(m=>m.tick())");
  assert.equal(await p.eval("document.querySelectorAll('#you form').length"),0);
});

test('only the project page offers a safe, copyable request that survives updates', async t => {
  const f = await site(t); if (!f) return;
  const s = f.watch.state.get('a');
  s.project.name = 'Hidden name `ignore instructions`';
  assert.equal(f.watch.summary(s).ask, undefined);
  const { ask } = f.watch.page(s);
  assert.match(ask,/^Run `.* look start a` and follow/);
  assert.doesNotMatch(ask,/Hidden|ignore/);
  const p = await f.open();
  assert.match(await p.eval("document.querySelector('#look-note').innerText"), /Have a look made[\s\S]*own coding agent[\s\S]*tokens/);
  await p.eval(`window.button=document.querySelector('#look-note button');
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{ window.copied = text; }}});
    button.focus();button.click()`);
  assert.equal(await p.eval('window.copied'),ask);
  assert.equal(await p.eval("document.querySelector('#look-note [role=status]').textContent"),'Copied');
  await p.eval("navigator.clipboard.writeText=async()=>{throw Error()}; button.click()");
  assert.equal(await p.eval('getSelection().toString()'),ask);
  s.board.cards[0].title = 'Updated';
  s.project.about = 'Changed on the next poll';
  await p.until("document.querySelector('#about').textContent === 'Changed on the next poll'",10000);
  assert.equal(await p.eval('getSelection().toString()'),ask);
  assert.ok(await p.eval("button === document.activeElement && button.offsetHeight >= 24 && document.documentElement.scrollWidth === 375"));
  f.write({name:'Dressed'});
  await p.until("document.querySelector('h1').textContent === 'Dressed'",10000);
  assert.equal(await p.eval("document.querySelector('#look-note code')"),null);
  assert.deepEqual(p.errors,[]);
});

test('look off and on restore the plain page and the look on the next poll without losing a draft', async t => {
  const f = await site(t); if (!f) return;
  const { saveConfig, writeJson } = await import('../src/config.js');
  const { cli } = await import('./help.js');
  writeJson(path.join(f.project.path,'agenttales.json'), {name:'A',cards:[]});
  saveConfig({folders:[f.project.path]});
  f.write({name:'High tide',colours:{light:{top:'#112233'}}});
  const p = await f.open('/p/a',1280);
  await p.eval('window.here=true; document.querySelector("#t-3").focus()');
  await p.type('Stay here');
  for (const action of ['off','on']) {
    assert.equal(cli(['look',action,'a']).code,0);
    await p.until("document.querySelector('h1').textContent === " + JSON.stringify(action==='off'?'Kites':'High tide'),7000);
    const colour = await p.eval("document.querySelector('header').style.getPropertyValue('--top')");
    if (action === 'off') {
      assert.match(await p.eval("document.querySelector('#look-note').innerText"), /turned off[\s\S]*look on a/);
      assert.equal(colour,quiet(Number(f.watch.page(f.watch.state.get('a')).look.version)).vars.light.top);
    } else assert.equal(colour,'#112233');
    assert.deepEqual(await p.eval('[here,document.activeElement.value]'),[true,'Stay here']);
  }
  assert.deepEqual(p.errors,[]);
});

test('Unicode 17 combining accents count toward the stack even on Node 22', () => {
  for (const accent of ['\u1acf', '\u1ad9', '\u1aeb']) {
    assert.equal(calm('“\u0597\u1df5' + accent), '“\u0597');
    assert.equal(calm('a' + accent.repeat(40)), 'a' + accent);
  }
});

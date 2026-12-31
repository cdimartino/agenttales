import { filter, places } from '../src/looks/css.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { demoFolders } from '../src/commands/demo.js';
import { saveConfig } from '../src/config.js';
import { serve } from '../src/server.js';
import { Watch } from '../src/watch.js';
import { ratio } from '../web/looks/colour.js';
import { paintLook, paintBoards, decode, measure, site, browser, randomLook, check } from './looks-help.js';

test('every map shape and label fits at 375, keeps its accessible name and frames results', async t => {
  const f = await site(t); if (!f) return;
  f.write({map:{shape:'comb',label:'number'},frames:'print'});
  const p = await f.open();
  assert.equal(await p.eval("document.querySelector('button.c .n')?.innerText"),'1');
  for (const shape of ['cells','tiles','comb','track','wall','rack']) for (const label of ['none','number','title']) {
    f.write({map:{shape,label,size:64},frames:'print'});
    await p.eval("import('/app.js').then(m => m.tick())");
    const result = await p.eval(`(() => {
      const map = document.querySelector('#map'), b = map.querySelector('button.c');
      return [map.dataset.shape,map.dataset.label,b.getAttribute('aria-label').includes('Piece 0'),
        [...map.querySelectorAll('button')].every(e => e.getBoundingClientRect().right <= innerWidth),
        document.querySelector('#shipped-list').dataset.frame,document.documentElement.scrollWidth];
    })()`);
    assert.deepEqual(result,[shape,label,true,true,'print',375]);
  }
  f.write({map:{shape:'rack'}});
  await p.size(1280,800);
  await p.eval("import('/app.js').then(m => m.tick())");
  assert.equal(await p.eval("getComputedStyle(document.querySelector('#map .group'),'::after').content"),'""');
  assert.deepEqual(p.errors,[]);
});

test('pixels behind words and all five card states in every demo and quiet look', async t => {
  const f = await site(t); if (!f) return;
  const dir = f.project.path;
  saveConfig({folders:[...demoFolders(dir), ...paintBoards(dir)]});
  const watch = new Watch();
  await watch.find();
  for (const s of watch.state.values()) watch.read(s);
  await watch.ship();
  const server = await serve(watch,{port:0});
  t.after(() => { server.closeAllConnections(); server.close(); });
  assert.equal(watch.state.size,6);
  for (const plain of [false,true]) {
    for (const [slug,s] of watch.state) {
      if (plain) {
        const off = path.join(dir,'home/looks',slug);
        fs.mkdirSync(off,{recursive:true});
        fs.writeFileSync(path.join(off,'off'),'');
      }
      const l = watch.page(s).look;
      assert.equal(l.from,plain ? 'name' : 'project',slug);
      assert.deepEqual(l.problems,[],slug);
      for (const v of Object.values(l.vars)) check(v,l.bands.includes('map') ? 'band' : 'page');
    }
    for (const dark of [false,true]) await Promise.all([...watch.state.keys()].map(async slug => {
      const p = await browser.open('http://127.0.0.1:'+server.address().port+'/p/'+slug,{dark});
      try {
        await p.until("document.querySelector('#live')?.textContent.startsWith('Up to date')");
        // Closed details can report text boxes over unrelated ink. Measure the actual words.
        await p.eval("document.querySelectorAll('.ask details').forEach(d => d.open = true)");
        // Measure after the local drawings have been decoded and checked.
        if (!plain && slug === 'track')
          await p.until("getComputedStyle(document.querySelector('#map')).getPropertyValue('--draw-done').includes('circle.svg')");
        for (const width of [1280,375]) {
          await p.size(width,800);
          await measure(p,path.join(dir,slug+'.png'),slug+' '+width+' '+(dark?'dark':'light')+' '+(plain?'plain':'demo'));
        }
        assert.deepEqual(p.errors,[]);
      } finally { await p.close(); }
    }));
  }
});

test('neighbours with the same hue show different patterns in the list', async t => {
  const f = await site(t); if (!f) return;
  const a = f.watch.state.get('a');
  f.watch.state.set('y',{...a,project:{...a.project,key:'demo:y',slug:'y',name:'Sails'}});
  const [x,y] = [...f.watch.state.values()].map(s => f.watch.summary(s).look);
  assert.equal(x.vars.light.top,y.vars.light.top);
  assert.notEqual(x.pattern,y.pattern);
  const p = await f.open('/',1280);
  // Compare identical integer boxes so different row offsets cannot change the pixels.
  await p.eval(`document.querySelectorAll('.sample').forEach((e,i) => {
    Object.assign(e.style,{position:'fixed',width:'102px',left:(20+i*120)+'px',top:'20px',zIndex:'1'});
  })`);
  const file = path.join(f.project.path,'samples.png');
  await p.picture(file);
  const img = decode(fs.readFileSync(file));
  let different = 0;
  for (let y=20;y<84;y++) for (let x=20;x<122;x++)
    if (img.at(x,y).some((c,i) => c !== img.at(x+120,y)[i])) different++;
  assert.ok(different>200,different+' different pixels');
});

test('a text result starts at the top of its row with the words inset', async t => {
  const f = await site(t); if (!f) return;
  f.write({frames:'tag'});
  const p = await f.open('/p/a',1280);
  assert.deepEqual(await p.eval(`(() => {
    const words = document.querySelector('.pic span'), tile = words.parentElement;
    const top = e => e.getBoundingClientRect().top;
    const range = document.createRange();
    range.selectNodeContents(words);
    const inset = top(range)-top(tile);
    // Compare the first line with the same type flush against the top.
    words.style.marginBlock = words.style.paddingBlock = '0';
    return [top(tile)-top(tile.closest('li')),inset-(top(range)-top(tile))];
  })()`),[0,14]);
});

test('titles stay readable above drawings and clear of moving cards and squeezed columns', async t => {
  const f = await site(t); if (!f) return;
  f.write({});
  fs.writeFileSync(path.join(f.yours,'k.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect fill="#fff"/><path d="M0 0H1V1H0Z"/></svg>');
  const p = await f.open('/p/a',1280);
  const bad = [];
  for (const rule of ['#map h2{color:#fff;background:#000 text}',
    '#map .group{background-color:#fff;background-image:url(k.svg)}',
    '#map .key{position:relative;box-shadow:0px 32px 0px 20px #fff}',
    '#map .c{translate:0px -52px}', '#now .row{display:grid;grid-template-columns:20px 20px}',
    '#map p{rotate:4deg}', '#now h3{rotate:4deg}', '#now h3{padding-inline:410px}']) {
    fs.writeFileSync(path.join(f.yours,'look.css'),rule);
    await p.eval("import('/app.js').then(m => m.tick())");
    const result = await p.eval(`(() => {
      const style = s => getComputedStyle(document.querySelector(s));
      const plate = style('.group h3').backgroundColor;
      return document.querySelector('#look-note details')?.textContent &&
        style('#map h2').backgroundClip !== 'text' && style('.key').boxShadow === 'none' &&
        style('button.c').translate === 'none' && style('#now h3').width !== '20px' &&
        style('#map p').rotate === 'none' && style('#now h3').rotate === 'none' &&
        parseFloat(style('#now h3').paddingLeft)<410 &&
        (style('.group').backgroundImage === 'none' || plate === 'rgb(255, 255, 255)');
    })()`);
    if (!result) bad.push(rule);
  }
  assert.deepEqual(bad,[]);
});

test('a clipped title uses its own background and still catches low contrast', async t => {
  const f = await site(t); if (!f) return;
  const p = await f.open('/p/a',1280);
  await p.eval(`{
    const row = document.createElement('div'), sheet = new CSSStyleSheet();
    row.id = 'pair';
    for (const title of ['Orders that send themselves', 'Returns']) {
      const label = document.createElement('span');
      label.textContent = title;
      row.append(label);
    }
    document.body.append(row);
    sheet.replaceSync('#pair {display:flex} #pair span {width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:white;background:black} #pair span+span {color:black;background:white} #pair.bad span:first-child {color:#333}');
    document.adoptedStyleSheets.push(sheet);
  }`);
  const check = () => measure(p,path.join(f.project.path,'pair.png'),'title');
  await check();
  await p.eval("document.querySelector('#pair').className = 'bad'");
  await assert.rejects(check(), /title Orders that send themselves/);
});

test('the pixel check catches a finished card painted into the shelf', async t => {
  const f = await site(t); if (!f) return;
  paintLook(f.shared,'tiles');
  // No live sheet, so a resize during capture cannot mend the fault we inject.
  fs.writeFileSync(path.join(f.shared,'look.css'),'');
  const p = await f.open('/p/a',1280);
  await p.eval(`{ const sheet = new CSSStyleSheet();
    sheet.replaceSync('#map .cells { background: #146452 }');
    document.adoptedStyleSheets.push(sheet); }`);
  await assert.rejects(measure(p,path.join(f.project.path,'invisible.png'),'shelf',true),/done contrast/);
});

test('coloured lanes, surrounding groups and wall pictures cannot hide cards', async t => {
  const f = await site(t); if (!f) return;
  for (const rule of ['#map .cells{background:#196252}', '#map .group{background:#196252}', 'wall']) {
    f.write(rule==='wall' ? {map:{shape:'wall'},backdrop:'wall.svg'} : {map:{size:24}});
    fs.writeFileSync(path.join(f.yours,'wall.svg'),'<svg xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#196252"/></svg>');
    fs.writeFileSync(path.join(f.yours,'look.css'),rule==='wall' ? '' : rule);
    const p = await f.open('/p/a',1280);
    assert.match(await p.eval("document.querySelector('#look-note').textContent"),/contrast|wall picture/);
    await measure(p,path.join(f.project.path,'mended.png'),rule,true);
    await p.close();
  }
});

test('a comb checks the fill inside the edge and a rack can keep its steel surround', async t => {
  const f = await site(t); if (!f) return;
  const p = await f.open('/p/a',1280);
  for (const shape of ['comb','rack']) {
    f.write({headings:{size:'large'},map:{shape,size:44},colours:{light:{done:'#ffc536',doing:'#1772bf',todo:'#efe4d2'}}});
    fs.writeFileSync(path.join(f.yours,'look.css'),(shape === 'rack' ? '#map .group{background:#196252}' : ''));
    await p.eval("import('/app.js').then(m => m.tick())");
    assert.equal(await p.eval("getComputedStyle(document.querySelector('#map h2')).fontSize"),'36px',shape);
  }
});

test('list samples contrast with their own paper in every demo and all 24 quiet hues', async t => {
  const f = await site(t); if (!f) return;
  saveConfig({folders:[...demoFolders(f.project.path), ...paintBoards(f.project.path)]});
  await f.watch.find();
  for (const s of f.watch.state.values()) f.watch.read(s);
  assert.equal(f.watch.state.size,6);
  const hues = new Set();
  for (let i=0;i<24;i++) {
    const slug = 'plain-'+i, key = '!'+String.fromCharCode(65+i);
    f.watch.state.set(slug,{project:{key,slug,name:slug,board:{name:'Test'}},board:{cards:[]}});
  }
  for (const s of f.watch.state.values()) {
    const {look} = f.watch.summary(s);
    if (look.from === 'name') hues.add(look.vars.light.top);
  }
  assert.equal(hues.size,24);
  const file = path.join(f.project.path,'list.png');
  const failures = [];
  for (const dark of [false,true]) {
    const p = await f.open('/',dark ? 375 : 1280,dark);
    await p.picture(file);
    const visible = decode(fs.readFileSync(file));
    const boxes = await p.eval(`[...document.querySelectorAll('.sample .c')].map(e => {
      const {x,y,width,height} = e.getBoundingClientRect();
      e.style.visibility = 'hidden';
      return [e.closest('a').pathname,e.className,x,y,width,height];
    })`);
    assert.equal(boxes.length,30*3);
    await p.picture(file);
    const paper = decode(fs.readFileSync(file));
    for (const [name,state,x,y,w,h] of boxes) {
      let strong = 0;
      for (let i=Math.ceil(x);i<x+w;i++) for (let j=Math.ceil(y);j<y+h;j++)
        if (ratio(visible.at(i,j),paper.at(i,j))>=3) strong++;
      if (!strong || strong<w*h*.05) failures.push([name,state,dark,strong]);
    }
    await p.close();
  }
  assert.deepEqual(failures,[]);
});

test('a grid cannot make two-digit scores read as their last digits', async t => {
  const f = await site(t); if (!f) return;
  const cards = f.watch.state.get('a').board.cards;
  cards.splice(0);
  for (const [state,n] of [['done',24],['doing',47],['todo',48]])
    for (let i=0;i<n;i++) cards.push({id:String(cards.length+1),title:'Piece '+i,links:[],state});
  f.write({});
  fs.writeFileSync(path.join(f.yours,'look.css'),'header .slats{display:grid;grid-template-columns:4px 4px 4px}');
  for (const width of [1280,375]) {
    const p = await f.open('/p/a',width);
    assert.deepEqual(await p.eval(`[...document.querySelectorAll('.slats')].map(e => {
      const [a,b] = [...e.children].map(i => i.getBoundingClientRect());
      return a.right<=b.left && b.right<=e.getBoundingClientRect().right+1 ? e.textContent : 'overlap';
    })`),['24','47','48']);
    assert.ok(await p.eval("document.querySelector('#look-note details')?.textContent"));
    await p.close();
  }
});

test('the same dashed edge passes at different fractional map positions', async t => {
  const f = await site(t); if (!f) return;
  paintLook(f.shared,'tiles');
  const p = await f.open('/p/a',1280);
  // Isolate the dashed edge from the contrasting stripes between dashes.
  await p.eval("document.querySelector('button.c.planned').style.cssText='background-image:none;border-style:dashed'");
  const coverage = [];
  for (const offset of [0.0625,0.859375]) {
    const top = await p.eval(`(() => {
      const card = document.querySelector('button.c.planned');
      const map = document.querySelector('#map');
      map.style.marginTop = '0px';
      const y = card.getBoundingClientRect().top;
      map.style.marginTop = (Math.ceil(y)-y+${offset})+'px';
      return card.getBoundingClientRect().top;
    })()`);
    assert.equal(top%1,offset);
    const measured = await measure(p,path.join(f.project.path,'edge.png'),'top '+top);
    coverage.push(measured.planned);
  }
  // Corner antialiasing can change a few pixels. Both rims are half solid.
  for (const portion of coverage) assert.ok(Math.abs(portion-.5)<.05,coverage.join(', '));
  assert.ok(Math.abs(coverage[0]-coverage[1])<.01,coverage.join(', '));
});

for (const banded of [true,false]) test('unfinished steps and text tiles read on '+(banded?'bands':'plain paper'), async t => {
  const f = await site(t); if (!f) return;
  f.watch.state.get('a').board.steps = ['Planning','Making','Checking','Done'];
  f.write({bands:banded ? ['now','shipped'] : [],colours:{light:{band:'#ccecd9',panel:'#fff'},dark:{band:'#183428',panel:'#fff'}}});
  for (const dark of [false,true]) {
    const p = await f.open('/p/a',375,dark);
    const [band,done,outline,tile,ink] = await p.eval(`(() => {
      const rgb = (selector,key='backgroundColor') =>
        getComputedStyle(document.querySelector(selector))[key].match(/\\d+/g).map(Number);
      const step = '.steps i:not(.p)';
      return [rgb('#now'),rgb('.steps .p'),
        parseFloat(getComputedStyle(document.querySelector(step)).borderWidth) ? rgb(step,'borderTopColor') : rgb(step),
        rgb('.pic'),rgb('.pic span','color')];
    })()`);
    assert.ok(ratio(outline,band)>=3 && ratio(done,band)>=3,'step marks');
    if (banded) assert.notDeepEqual(tile,band);
    assert.ok(ratio(ink,tile)>=4.5);
    await p.close();
  }
});

test('a top picture cannot move under the words through its box or an image selector', async t => {
  const f = await site(t); if (!f) return;
  const p = await f.open('/p/a',1280);
  const failures = [];
  for (const [place,rule] of [
    ['behind','header .banner{margin-inline:0px 600px}'],
    ['beside','header .banner{padding:500px;background:#fff}'],
    ['behind','header .banner{border:600px solid #fff}'],
    ['beside','header .banner{margin:0px 120px}'],
    ['beside','img{margin-inline:0px 300px}'],
    ['behind','header img:is(.banner){border-width:500px;border-style:solid}']]) {
    f.write({about:'An afternoon of flying paper kites across the bay and back.',
      colours:{light:{top:'#142941','top-ink':'#fff'}},top:{picture:'white.svg',height:280,place}});
    fs.writeFileSync(path.join(f.yours,'white.svg'),'<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#fff" width="100%" height="100%"/></svg>');
    fs.writeFileSync(path.join(f.yours,'look.css'),rule);
    await p.eval("import('/app.js').then(m => m.tick())");
    const safe = await p.eval(`(() => {
      const s = getComputedStyle(document.querySelector('.banner'));
      return s.margin === '0px' && s.padding === '0px' && s.borderWidth === '0px' &&
        !!document.querySelector('#look-note details');
    })()`);
    if (!safe) failures.push(rule);
    try {
      await measure(p,path.join(f.project.path,'banner.png'),rule,true);
    } catch (e) { failures.push(e.message); }
  }
  assert.deepEqual(failures,[]);
});

test('scores and card labels need room inside their boxes', async t => {
  const f = await site(t); if (!f) return;
  const p = await f.open('/p/a',1280);
  const failures = [];
  for (const [label,rule] of [['none','header .fig{display:grid;grid-template-columns:40px 9px}'],
    ['number','#map .cells .c{padding:23px}'],['title','#map .cells .c{padding-inline:85px}']]) {
    f.write({map:{label}});
    fs.writeFileSync(path.join(f.yours,'look.css'),rule);
    await p.eval("import('/app.js').then(m => m.tick())");
    if (!await p.eval(`document.querySelector('#look-note').textContent.includes('left out') &&
        [...document.querySelectorAll('.fig>span,.c .n,.c .t')].every(e =>
          !e.getClientRects().length || e.getBoundingClientRect().width>0)`)) failures.push(rule);
  }
  assert.deepEqual(failures,[]);
});

test('fixed seeds keep words and all five states readable on changing paper', async t => {
  const f = await site(t); if (!f) return;
  const {project,board} = f.watch.state.get('a');
  project.about = 'An afternoon of flying paper kites across the bay and back again.';
  board.steps = ['Planning','Making','Checking'];
  board.cards = Array.from({length:15},(_,i) => ({id:String(i+1),title:'Kite number '+i,group:'Group '+i%2,
    state:['done','doing','todo','planned','done'][i%5],step:'Making',links:[],
    waiting:i===6 ? {text:'Red or blue?',links:[]} : null,summary:'Some words about this one.'}));
  const jobs = [], failures = [];
  for (const seed of [1,2,3,4,20,56,105,109,110,116,129,147,163,204,209,210,211,212,213]) {
    const slug = 'r'+seed, folder = path.join(f.yours,'..',slug);
    const {settings,dots,sheet} = randomLook(seed);
    if (seed===210) {
      assert.equal(settings.headings?.style,'label');
      assert.match(filter(sheet,()=>'/dots.svg',true).source,/h2\{background/);
    }
    f.watch.state.set(slug,{project:{...project,key:slug,slug},board});
    f.write(settings,folder);
    fs.writeFileSync(path.join(folder,'look.css'),sheet);
    fs.writeFileSync(path.join(folder,'dots.svg'),dots);
    for (const dark of [false,true]) jobs.push({slug,dark});
  }
  async function worker() {
    while (jobs.length) {
      const {slug,dark} = jobs.shift(), label = slug+(dark?' dark':' light');
      const p = await f.open('/p/'+slug,dark?375:1280,dark);
      try {
        // Pixel samples can miss the very edge of a glyph on another OS.
        const guards = await p.eval(`(() => {
          const plates = [...document.querySelectorAll('.look-part [style]')].filter(e =>
            !e.matches('.cells') && e.style.getPropertyPriority('background')==='important');
          return [plates.every(e=>getComputedStyle(e).boxShadow.endsWith(' 3px')),
            [...document.querySelectorAll('.key .c')].every(e=>getComputedStyle(e).boxShadow==='none')];
        })()`);
        if (!guards[0]) failures.push(label+' plate');
        if (!guards[1]) failures.push(label+' key');
        await measure(p,path.join(f.project.path,label+'.png'),label,true);
      } catch (e) { failures.push(e.message); }
      finally { await p.close(); }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  assert.deepEqual(failures,[]);
});

test('heading styles, alternating colours and gentle movement belong to the page', async t => {
  const f = await site(t); if (!f) return;
  const {cards} = f.watch.state.get('a').board;
  for (let i=0;i<4;i++) cards.push({...cards[0],id:String(i+10)});
  const done = ['#196252','#105138','#105548','#054542','#005652'];
  for (const movement of ['bob','drift']) {
    f.write({movement,top:{picture:'kite.svg'},mark:'kite.svg',map:{shape:'wall',gap:'wide',cut:'slant'},
      headings:{style:movement==='bob'?'mark':'label',size:'large',weight:800,spacing:2,tilt:2},colours:{light:{done}}});
    fs.writeFileSync(path.join(f.yours,'kite.svg'),'<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>');
    const p = await f.open();
    const fills = await p.eval(`[...document.querySelectorAll('#map .c.done')].map(e=>getComputedStyle(e).backgroundColor)`);
    assert.equal(new Set(fills).size,5);
    assert.equal(fills[0],fills[1]);
    assert.ok(await p.eval(`getComputedStyle(document.querySelector('button.c')).clipPath.startsWith('polygon') &&
      getComputedStyle(document.querySelector('#map h2')).fontWeight==='800'`));
    await f.checkMotion(3000);
    await p.close();
  }
});

test('at the limits, words stay in their column and the question stays within reach', async t => {
  const f = await site(t); if (!f) return;
  const {project,board} = f.watch.state.get('a');
  const wide = n => 'W'.repeat(n);
  Object.assign(project,{name:wide(60),about:wide(240),links:Array.from({length:6},(_,i)=>
    ({label:wide(40),url:'https://example.com/'+i}))});
  for (const c of board.cards) c.title = wide(120);
  const p = await f.open('/p/a',1280);
  const inspect = `(async () => {
    const {fig} = await import('/page.js');
    document.querySelector('#score').innerHTML = ['finished','stopped','to come','needs you','going'].map(s=>fig(8888,s)).join('');
    const box = e=>e.getBoundingClientRect(), img = document.querySelector('.banner');
    const failures = [], words = [];
    for (const e of document.querySelectorAll('header h1,header #about,header a,.fig>span,.slats i,.look-part h2')) {
      const r = box(e);
      if (!r.width) continue;
      if (r.left<0 || r.right>innerWidth+1 || e.scrollWidth>e.clientWidth+1 && e.clientWidth) failures.push(e.tagName);
      if (img && r.right>box(img).left && r.top<box(img).bottom && r.bottom>box(img).top) failures.push('picture');
      if (words.some(b=>r.right>b.left && r.left<b.right && r.top<b.bottom && r.bottom>b.top)) failures.push('overlap');
      words.push(r);
    }
    if ([...document.querySelectorAll('.look-part,.cells')].some(e=>e.scrollWidth>e.clientWidth+1)) failures.push('overflow');
    return [Math.round(box(document.querySelector('#you')).top+scrollY),failures];
  })()`;
  const widths = [2560,1280,900,899,375], quiet = {}, extra = {}, failures = [];
  for (const width of widths) {
    await p.size(width,800);
    quiet[width] = (await p.eval(inspect))[0];
  }
  let i = 0;
  for (const shape of ['cells','tiles','wall','rack','comb','track']) for (const label of ['none','number','title']) {
    const style = ['label','line','plain','mark'][i++%4];
    f.write({map:{shape,label,size:64,gap:'wide'},headings:{style,size:'large',tilt:2,spacing:2},
      top:{place:i%2?'behind':'beside',picture:'white.svg',height:320},type:{head:'serif',body:'serif',figures:'serif'}});
    fs.writeFileSync(path.join(f.yours,'white.svg'),'<svg xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/></svg>');
    await p.eval("import('/app.js').then(m=>m.tick())");
    for (const width of widths) {
      await p.size(width,800);
      const [top,bad] = await p.eval(inspect);
      if (bad.length) failures.push([shape,label,width,...bad]);
      extra[width] = Math.max(extra[width]||0,top-quiet[width]);
    }
  }
  t.diagnostic(JSON.stringify({quiet,extra}));
  assert.deepEqual(failures,[]);
  assert.ok(Math.max(...Object.values(extra))<=900);
});

test('every permitted paint leaves every box still, including a scrolled redraw', async t => {
  const f = await site(t); if (!f) return;
  const extreme = {padding:['80px'],color:['#0000','red'],background:['#ffff00','radial-gradient(black,white)'],
    'background-color':['#fff0','black'],'background-size':['1px','4000px'],'background-position':['-4000px 0'],
    'background-image':['linear-gradient(red,blue)','repeating-linear-gradient(45deg,#000 0 1px,#fff 1px 400px)'],
    'border-color':['transparent'],'border-radius':['0','12px'],'box-shadow':['6px 0 0 #fff','0 0 6px #444']};
  const sheets = [];
  for (const [selector,keys] of Object.entries(places)) for (const key of keys) {
    const target = selector==='h2.label' ? 'h2' : selector;
    const values = [...extreme[key]];
    if (key==='border-radius' && selector==='#map .c') values.push('4000px');
    if (key==='box-shadow' && selector!=='#map .c') values.push('6px 0 2px 2px red');
    for (const value of values) {
      const rule = target+'{'+key+':'+value+'}';
      const r = filter(rule,undefined,selector==='h2.label');
      assert.ok(r.sheet,rule);
      sheets.push(r.sheet);
    }
  }
  f.write({headings:{style:'label'},top:{picture:'dots.svg'}});
  fs.writeFileSync(path.join(f.yours,'dots.svg'),'<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
  const p = await f.open('/p/a',1280);
  for (const width of [1280,900,375,1280]) {
    await p.size(width,650);
    if (width===1280 && await p.eval("!!window.checked")) {
      await p.eval("scrollTo(0,500)");
      f.watch.state.get('a').board.cards[1].title = 'Another kite';
      await p.eval("import('/app.js').then(m => m.tick())");
      assert.ok(await p.eval('scrollY>0'));
    }
    const moved = await p.eval(`(() => {
      window.checked = true;
      const sheet = new CSSStyleSheet();
      document.adoptedStyleSheets.push(sheet);
      const gallery = document.querySelector('.pic'), picture = document.querySelector('.banner');
      gallery.append(picture.cloneNode(),document.createElement('video'));
      const note = document.querySelector('#looking');
      note.hidden=false;
      note.textContent='Still looking for pictures';
      const elements = [...document.querySelectorAll('body *')];
      const boxes = () => elements.flatMap(e => {
        const r = e.getBoundingClientRect();
        return [r.x+scrollX,r.y+scrollY,r.width,r.height];
      });
      const base = boxes();
      const bad = ${JSON.stringify(sheets)}.filter(css => {
        sheet.replaceSync(css);
        return boxes().some((v,i)=>Math.abs(v-base[i])>.01);
      });
      document.adoptedStyleSheets.pop();
      gallery.lastChild.remove();
      gallery.lastChild.remove();
      return bad;
    })()`);
    assert.deepEqual(moved,[],String(width));
  }
});

test('even an unfiltered sheet is removed on a scrolled update and resize', async t => {
  const f = await site(t); if (!f) return;
  f.write({});
  const p = await f.open('/p/a',1280);
  const failures = [];
  for (const step of ['top','scroll','resize']) {
    if (step==='scroll') {
      await p.eval('scrollTo(0,500)');
      f.watch.state.get('a').board.cards[1].title = 'Another kite';
      await p.eval("import('/app.js').then(m=>m.tick())");
    }
    if (step==='resize') await p.size(1100,560);
    for (const sheet of ['header h1{padding:1200px 0}','h1{padding:200px 0}','#looking{padding:60px}',
      // Scroll anchoring can hold every measured box still in the viewport.
      'body::before{content:"";display:block;height:100px}']) {
      const result = await p.eval(`import('/looks/keep.js').then(async ({judge}) => {
        const {page} = await import('/page.js');
        const note = document.querySelector('#looking');
        note.hidden = false;
        note.textContent = 'Looking for pictures';
        const top = () => document.querySelector('#you').getBoundingClientRect().top+scrollY;
        const y = top(), scrolled = scrollY;
        const notes = judge({...page.data.look,sheet:${JSON.stringify(sheet)}});
        const ok = notes.some(m=>m.includes('Turned off')) && top()===y;
        judge(page.data.look);
        return [scrolled,ok];
      })`);
      if (!result[1] || step!=='top' && !result[0]) failures.push([step,sheet,result]);
    }
  }
  assert.deepEqual(failures,[]);
});

test('header contrast survives a second tick and a late gallery note gets its own repair', async t => {
  const f = await site(t); if (!f) return;
  f.write({});
  fs.writeFileSync(path.join(f.yours,'look.css'),
    'a{color:#174e89}.slats i{color:#fff}.fig{color:#20425c}#shipped-list p{color:#101720}');
  const read = f.watch.page.bind(f.watch);
  f.watch.page = s => ({...read(s),looking:null});
  const failures = [];
  for (const dark of [false,true]) {
    const p = await f.open('/p/a',1280,dark);
    const check = async (when,selector) => {
      const pairs = await p.eval(`[...document.querySelectorAll('${selector}')].map(e => {
        const rgb = c => c.match(/[\\d.]+/g).map(Number);
        let paper = e;
        while (rgb(getComputedStyle(paper).backgroundColor).length !== 3) paper = paper.parentElement;
        return [e.textContent,rgb(getComputedStyle(e).color),rgb(getComputedStyle(paper).backgroundColor)];
      })`);
      assert.ok(pairs.length);
      for (const [text,ink,bg] of pairs) if (ratio(ink,bg)<4.5) failures.push([when,dark,text,ratio(ink,bg)]);
    };
    const header = '#crumb a,.slats i,.fig > span';
    await check('first',header);
    await p.eval("import('/app.js').then(m=>m.tick())");
    await check('second',header);
    assert.ok(await p.eval("document.querySelector('#looking').hidden"));
    await p.eval(`import('/shipped/shipped.js').then(async m => {
      const {page} = await import('/page.js');
      page.data.looking = {looked:1,of:2};
      m.project();
    })`);
    await check('late','#looking:not([hidden])');
    await p.close();
  }
  assert.deepEqual(failures,[]);
});

test('keyboard focus stands out on gallery tiles painted the same colour as the ink', async t => {
  const f = await site(t); if (!f) return;
  f.write({frames:'card'});
  fs.writeFileSync(path.join(f.yours,'look.css'),'.shipped li{background:var(--ink)}');
  const failures = [];
  for (const dark of [false,true]) {
    const p = await f.open('/p/a',dark ? 375 : 1280,dark);
    await p.key('Tab');
    await p.eval("document.querySelector('.shipped button').focus({preventScroll:true})");
    const file = path.join(f.project.path,'focus.png');
    await p.picture(file);
    const img = decode(fs.readFileSync(file));
    const [x,y,w,h,ink] = await p.eval(`(() => {
      const b = document.querySelector('.shipped button:focus-visible');
      const r = b.getBoundingClientRect();
      return [r.x+scrollX,r.y+scrollY,r.width,r.height,getComputedStyle(b.closest('li')).backgroundColor];
    })()`);
    assert.equal(ink,dark ? 'rgb(241, 246, 255)' : 'rgb(20, 34, 53)');
    // Each side has 14px of padding. Compare the ring to bare tile 9px out.
    for (const [cx,cy,dx,dy] of [[x,y+h/2,-1,0],[x+w,y+h/2,1,0],[x+w/2,y,0,-1],[x+w/2,y+h,0,1]]) {
      const at = d => img.at(Math.floor(cx+dx*d),Math.floor(cy+dy*d));
      const visible = [.5,1.5,2.5,3.5,4.5,5.5].filter(d => ratio(at(d),at(9))>=3);
      if (visible.length<2) failures.push({dark,dx,dy,visible});
    }
    await p.close();
  }
  assert.deepEqual(failures,[]);
});

test('sizing or shifting a rack background cannot repeat the screws under the lights', async t => {
  const f = await site(t); if (!f) return;
  f.write({map:{shape:'rack',size:40}});
  const file = path.join(f.project.path,'rack.png'), failures = [];
  for (const dark of [false,true]) {
    const css = path.join(f.yours,'look.css');
    fs.writeFileSync(css,'');
    const p = await f.open('/p/a',1280,dark);
    const lane = async () => {
      await p.picture(file);
      const [top,bottom] = await p.eval(`(() => {
        const r = document.querySelector('.cells').getBoundingClientRect();
        return [Math.ceil(r.top+scrollY),Math.floor(r.bottom+scrollY)];
      })()`);
      return decode(fs.readFileSync(file)).rows(top,bottom-top);
    };
    const plain = await lane();
    for (const rule of ['background-size:14px 6px','background-position:36px 0']) {
      fs.writeFileSync(css,'#map .cells{'+rule+'}');
      await p.eval("import('/app.js').then(m=>m.tick())");
      if (!plain.equals(await lane())) failures.push({dark,rule});
    }
    await p.close();
  }
  assert.deepEqual(failures,[]);
});

test('a lane or a drawing can hide only the second finished colour', async t => {
  const f = await site(t); if (!f) return;
  const {cards} = f.watch.state.get('a').board;
  cards.push({...cards[0],id:'6'});
  f.write({colours:{light:{done:['#216754','#000']}}});
  fs.writeFileSync(path.join(f.yours,'look.css'),'#map .cells{background:#000}');
  const p = await f.open();
  assert.match(await p.eval("document.querySelector('#look-note').textContent"),/section colour/);
  // The white wash leaves the first green separate from black, but makes
  // the second grey too similar to the washed black in-progress cards.
  f.write({colours:{light:{done:['#196252','#111'],doing:'#000'}},drawings:{done:'wash.svg',doing:'wash.svg'}});
  fs.writeFileSync(path.join(f.yours,'wash.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">'+
    '<rect width="20" height="20" fill="#fff" opacity=".28"/></svg>');
  const {drawings,vars} = f.read();
  const results = await p.eval(`import('/looks/keep.js').then(async ({drawingsReadable}) => {
    const {done2,...single} = ${JSON.stringify(vars.light)};
    const test = palette => drawingsReadable(${JSON.stringify(drawings)},palette);
    return [await test(single),await test({...single,done2}),await test({...single,done2:single.done})];
  })`);
  assert.deepEqual(results,[true,false,true]);
});

test('currentColor cannot make a background follow the repaired ink', async t => {
  const f = await site(t); if (!f) return;
  f.write({headings:{style:'label'}});
  fs.writeFileSync(path.join(f.yours,'look.css'),[
    '.slats i{background:currentColor}',
    '#map h2{background:CURRENTCOLOR}',
    '#shipped-list h2{background-color:cUrReNtCoLoR;color:#fff}',
  ].join('\n'));
  const failures = [];
  for (const dark of [false,true]) {
    const p = await f.open('/p/a',dark ? 375 : 1280,dark);
    const pairs = await p.eval(`[...document.querySelectorAll('.slats i,#map h2,#shipped-list h2')].map(el=>{
      const s = getComputedStyle(el), rgb = c => c.match(/\\d+/g).map(Number);
      return [el.textContent,rgb(s.color),rgb(s.backgroundColor)];
    })`);
    assert.ok(pairs.length>=3);
    for (const [text,ink,paper] of pairs) if (ratio(ink,paper)<4.5)
      failures.push([dark,text,ratio(ink,paper)]);
    await p.close();
  }
  assert.deepEqual(failures,[]);
  for (const line of [1,2,3]) assert.ok(f.read().problems.some(m=>m.includes('line '+line+': left out background')));
});

test('every paint in the guide changes computed style on every map shape', async t => {
  const f = await site(t); if (!f) return;
  f.write({headings:{style:'label'},map:{label:'title'},links:[{label:'Guide',url:'https://example.org'}],
    top:{picture:'dots.svg'}});
  fs.writeFileSync(path.join(f.yours,'dots.svg'),'<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>');
  const p = await f.open('/p/a',1280);
  const values = {color:'#450071',background:'#ffd400','background-color':'#ffd400',
    'background-size':'37px','background-position':'21px 13px','background-image':'linear-gradient(red,blue)',
    'border-color':'#f0f','border-radius':'11px','box-shadow':'0 0 0 4px #0f0'};
  const rules = [];
  for (const [place,keys] of Object.entries(places)) for (const key of keys) {
    const target = place==='h2.label' ? 'h2' : place;
    const rule = target+'{'+key+':'+values[key]+'}';
    const {sheet,problems} = filter(rule,undefined,place==='h2.label');
    assert.deepEqual(problems,[],rule);
    rules.push({sheet,rule,target,key});
  }
  const missed = await p.eval(`(() => {
    const sheet = new CSSStyleSheet(), bad = [];
    document.adoptedStyleSheets.push(sheet);
    document.querySelector('.pic').append(new Image(),document.createElement('video'));
    for (const shape of ['cells','tiles','comb','track','wall','rack']) {
      document.querySelector('#map').dataset.shape = shape;
      for (const {sheet:css,rule,target,key} of ${JSON.stringify(rules)}) {
        const nodes = [...document.querySelectorAll(target)].filter(e =>
          e.closest('.look-part') && !e.matches('.key .c,.fig.you i'));
        // A shorthand can lose just the one edge a shelf actually draws.
        const read = e => {
          const style = getComputedStyle(e);
          if (key==='border-color') return ['Top','Right','Bottom','Left'].every(side =>
            style['border'+side+'Color']==='rgb(255, 0, 255)');
          return style.getPropertyValue(key);
        };
        const before = nodes.map(read);
        sheet.replaceSync(css);
        if (!nodes.length || nodes.some((e,i)=>read(e)===before[i])) bad.push(shape+' '+rule);
        const amber = getComputedStyle(document.querySelector('.fig.you i'));
        if (amber.backgroundColor!=='rgb(255, 180, 92)' || amber.backgroundImage!=='none') bad.push(shape+' lost amber');
        sheet.replaceSync('');
      }
    }
    document.adoptedStyleSheets.pop();
    return bad;
  })()`);
  assert.deepEqual(missed,[]);
});

test('unchanged look messages stay selected across ticks and update after an edit', async t => {
  const f = await site(t); if (!f) return;
  f.write({});
  const css = path.join(f.yours,'look.css');
  fs.writeFileSync(css,'h1{padding:20px}');
  const p = await f.open();
  const selected = await p.eval(`import('/app.js').then(async ({tick}) => {
    const details = document.querySelector('#look-note details');
    details.open = true;
    getSelection().selectAllChildren(details.querySelector('p'));
    await tick();
    return getSelection().toString();
  })`);
  assert.match(selected,/padding/);
  fs.writeFileSync(css,'h1{margin:5px}');
  await p.eval("import('/app.js').then(m=>m.tick())");
  assert.match(await p.eval("document.querySelector('#look-note details[open] p').textContent"),/margin/);
});

test('long titles fit two complete lines at 375 on every map shape', async t => {
  const f = await site(t); if (!f) return;
  const {cards} = f.watch.state.get('a').board;
  for (const c of cards) c.title = 'Choose a steady place to land after a long crossing';
  const p = await f.open('/p/a',375);
  const failures = [];
  for (const shape of ['cells','tiles','comb','track','wall','rack']) for (const size of [28,64]) {
    f.write({map:{shape,label:'title',size}});
    await p.eval("import('/app.js').then(m=>m.tick())");
    assert.equal(await p.eval("document.querySelectorAll('#map[data-shape="+shape+"] .cells button.c').length"),cards.length);
    const cut = await p.eval(`[...document.querySelectorAll('.cells button.c')].filter(card=>{
      const title = card.querySelector('.t'), line = parseFloat(getComputedStyle(title).lineHeight);
      // Measure before rotation. A tilted wall has a larger bounding box.
      return Math.abs(title.offsetHeight-2*line)>1 || title.offsetTop<0 ||
        title.offsetTop+title.offsetHeight>card.clientHeight ||
        !card.getAttribute('aria-label').includes(title.textContent);
    }).length`);
    if (cut) failures.push({shape,size,cut});
  }
  assert.deepEqual(failures,[]);
});

test('row clips leave keyboard focus rings whole on both pages', async t => {
  const f = await site(t); if (!f) return;
  const a = f.watch.state.get('a'), file = path.join(f.project.path,'ring.png');
  f.watch.state.set('b',{...a,project:{...a.project,key:'demo:b',slug:'b',name:'Boats'}});
  for (const width of [1280,375]) for (const route of ['/','/p/a']) {
    const p = await f.open(route,width,width===375);
    await p.key('Tab');
    for (const selector of route==='/' ? ['#you .rows a','.projects a'] : ['#others a']) {
      const style = await p.eval(`(() => {
        const a = document.querySelector('${selector}');
        a.focus({preventScroll:true});
        return [a.matches(':focus-visible'),getComputedStyle(a).outlineStyle,getComputedStyle(a.closest('li')).overflow];
      })()`);
      assert.deepEqual(style,[true,'solid','clip'],selector);
      await p.picture(file);
      const clipped = decode(fs.readFileSync(file));
      await p.eval(`document.querySelector('${selector}').closest('li').style.overflow='visible'`);
      await p.picture(file);
      const open = decode(fs.readFileSync(file));
      assert.ok(clipped.rows(0,clipped.h).equals(open.rows(0,open.h)),selector+' at '+width);
    }
    await p.close();
  }
});

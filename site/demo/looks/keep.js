import { readable, distance, states, rgb } from './colour.js';

let sheet, fixes = [], loaded = [];
const parts = () => [...document.querySelectorAll('.look-part:not([hidden])')];
const numbers = c => c.match(/[\d.]+/g)?.map(Number);
function fix(e,k,v) {
  fixes.push([e,k,e.style.getPropertyValue(k)]);
  e.style.setProperty(k,v,'important');
}
function reset(start = 0) {
  sheet?.replaceSync('');
  for (const [e,k,v] of fixes.splice(start).reverse()) {
    if (e.style.getPropertyPriority(k) === 'important') e.style.setProperty(k,v);
  }
}

// Measure in document coordinates. Chrome can move the viewport while
// applying a sheet to keep the visible content anchored in place.
function still() {
  const nodes = [document.querySelector('#you')];
  let cards = 0;
  for (const part of parts()) {
    nodes.push(part);
    for (const el of part.querySelectorAll('*')) {
      if (el.matches('button.c') && ++cards>60) continue;
      if (cards>60 && el.matches('.c > *')) continue;
      nodes.push(el);
    }
  }
  const box = el => {
    const r = el.getBoundingClientRect();
    return [r.x+scrollX,r.y+scrollY,r.width,r.height];
  };
  const before = nodes.filter(Boolean).map(el=>[el,box(el)]);
  return () => before.every(([el,was]) => box(el).every((v,i)=>Math.abs(v-was[i])<=.5));
}

// Only use a flat background if it is opaque. For an unknown image, gradient
// or translucent layer take the full range. A solid plate then always works.
function behind(el,l) {
  const range = [];
  for (let e=el;e;e=e.parentElement) {
    const s = getComputedStyle(e), bg = numbers(s.backgroundColor);
    if (s.backgroundImage !== 'none') {
      const name = /^url\("[^"]*\/([\w-]+\.svg)\?[^"]*"\)$/.exec(s.backgroundImage)?.[1];
      if (!name || !l.ranges[name]) return ['#000','#fff'];
      range.push(...l.ranges[name]);
    }
    if (bg?.length === 3) {
      if (!range.length) return [bg];
      // Mixing two paints can be darker than either. Bound channels
      // independently, including the paper through transparent areas.
      const layers = [bg,...range.map(rgb)];
      return [Math.min,Math.max].map(bound => [0,1,2].map(i => bound(...layers.map(c=>c[i]))));
    }
    if (!bg || bg[3]) return ['#000','#fff'];
  }
  return ['#000','#fff'];
}
function words(l) {
  let repaired = false;
  for (const part of parts()) {
    const walk = document.createTreeWalker(part,NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const e = walk.currentNode.parentElement;
      if (!walk.currentNode.data.trim() || e.closest('[hidden],.c') || !e.getClientRects().length) continue;
      const range = behind(e,l), fg = numbers(getComputedStyle(e).color);
      if (fg?.length === 3 && readable(fg,range,4.6)) continue;
      repaired = true;
      const ink = ['#000','#fff'].find(c => readable(c,range,4.6));
      if (!ink) {
        const plate = part.matches('header') ? 'var(--top)' : 'var(--bg)';
        fix(e,'background',plate);
        fix(e,'box-shadow','0 0 0 3px '+plate);
      }
      fix(e,'color',ink || 'var(--ink)');
    }
  }
  return repaired;
}

const fills = [...states,'done2','done3','done4','done5'];

// Settings give every state a rim that reads on the section paper.
// Use that paper if the sheet supplies a surface too close to a rim.
function visibleEdges(map,paper) {
  const style = getComputedStyle(map);
  return fills.every(k => {
    const edge = style.getPropertyValue('--'+k+'-edge').trim();
    return !edge || readable(edge,paper,3);
  });
}

function lanes(map,l) {
  let repaired = false;
  for (const lane of map.querySelectorAll('.cells')) {
    const paper = behind(lane,l);
    if (visibleEdges(map,paper)) continue;
    fix(lane,'background','var(--bg)');
    repaired = true;
  }
  return repaired;
}

export function judge(l) {
  reset();
  const map = document.querySelector('#map'), notes = [];
  // A wall can have a picture even without a sheet. Every edge was checked
  // against the section, so expose that paper if the picture is too close.
  if (l.backdrop && l.map.shape === 'wall') {
    const lane = map.querySelector('.cells');
    if (lane) {
      if (!visibleEdges(map,behind(lane,l))) {
        fix(map,'--paper','none');
        notes.push('Left out the wall picture because cards could disappear against it.');
      }
    }
  }
  if (!l.sheet) return notes;
  if (!window.CSSScopeRule || !CSSStyleSheet.prototype.replaceSync) return [...notes,'This browser uses settings alone.'];
  if (!sheet) {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets,sheet];
  }
  const kept = fixes.length;
  try {
    const unchanged = still();
    sheet.replaceSync(l.sheet);
    if (unchanged()) {
      if (lanes(map,l)) notes.push('Used the section colour behind cards for contrast.');
      if (words(l)) notes.push('Adjusted look.css for contrast.');
      return notes;
    }
  } catch { /* A browser that cannot measure a sheet must not keep it. */ }
  reset(kept);
  return [...notes,'Turned off look.css because the layout could hide or move part of the page.'];
}

// Test the art once per fill, before it can cover any cards. Compare
// the actual composited pixels, including pairs that share an icon.
export async function drawingsReadable(drawings,colours) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 20;
  const c = canvas.getContext('2d',{willReadFrequently:true});
  const samples = [];
  for (const key of fills) {
    if (!colours[key]) continue;
    const state = key.startsWith('done') ? 'done' : key;
    c.clearRect(0,0,20,20);
    if (drawings[state]) {
      const image = new Image();
      image.src = drawings[state];
      await image.decode();
      c.drawImage(image,0,0,20,20);
      const ink = c.getImageData(0,0,20,20).data;
      let covered = 0;
      for (let i=3;i<ink.length;i+=4) covered += ink[i];
      if (covered > 400*255*.30) return false;
    }
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = colours[key];
    c.fillRect(0,0,20,20);
    c.globalCompositeOperation = 'source-over';
    const data = c.getImageData(0,0,20,20).data, pixels = [];
    for (let i=0;i<data.length;i+=4) pixels.push([data[i],data[i+1],data[i+2]]);
    for (const [kind,other] of samples) {
      if (kind === state) continue; // The finished colours can match one another.
      const mean = pixels.reduce((sum,x,i) => sum+distance(x,other[i]),0)/pixels.length;
      if (mean < .10) return false;
    }
    samples.push([state,pixels]);
  }
  return true;
}

export function fonts(l,refresh) {
  for (const face of loaded) document.fonts.delete(face);
  const batch = loaded = [];
  for (const [role,url] of Object.entries(l.fonts)) {
    const name = 'look'+role;
    const face = new FontFace(name,'url("'+url+'")',role === 'head' ? {weight:'400 900'} : {});
    face.load().then(() => {
      if (batch !== loaded) return;
      document.fonts.add(face);
      const c = document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      const weight = role === 'head' ? l.headings.weight || 700 : 400;
      // A variable font can lose its ink at another weight or optical size.
      // Card titles use bold even when section headings use a different weight.
      const samples = role === 'head' ? [[700,17],[700,20],[700,32]] :
        role === 'body' ? [[400,16],[400,17]] : [[700,13],[700,34]];
      for (const [w,size] of [...samples,[weight,32]]) {
        c.font = w+' '+size+'px '+name;
        const scale = size/32;
        for (const word of ['Waiting','PROJECTS','0123456789']) {
          const {width,actualBoundingBoxAscent:up,actualBoundingBoxDescent:down} = c.measureText(word);
          if (width < word.length*7*scale || width > word.length*42*scale ||
              up < 10*scale || up > 36*scale || down > 14*scale || up+down < 12*scale) throw new Error();
        }
      }
      // The last sample leaves the requested face at 32px for the glyph check.
      const seen = new Set();
      for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789') {
        if (c.measureText(letter).width < 1) throw new Error();
        c.clearRect(0,0,60,50);
        c.fillText(letter,3,36);
        const pixels = c.getImageData(0,0,60,50).data;
        if (!pixels.some(Boolean)) throw new Error();
        seen.add(String(pixels));
      }
      if (seen.size < 36) throw new Error();
      loaded.push(face);
      for (const el of document.querySelectorAll('.look-part,#box')) el.style.setProperty('--'+role,name+',system-ui');
      refresh();
    }).catch(() => {
      document.fonts.delete(face);
      if (batch === loaded) refresh('Could not read the '+role+' font. Used system type.');
    });
  }
}

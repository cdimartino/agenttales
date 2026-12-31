import { judge, fonts, drawingsReadable } from './keep.js';
import { $, links, slug, store } from '../page.js';
import { states, ratio, pen } from './colour.js';
import { invite } from './invite.js';

export const order = 100;
const modes = matchMedia('(prefers-color-scheme: dark)');
const families = { sans:'system-ui', serif:'Georgia, serif', mono:'ui-monospace, monospace',
  rounded:'ui-rounded, system-ui', slab:'Rockwell, Georgia, serif', narrow:'"Arial Narrow", sans-serif' };
const header = document.querySelector('header');
const parts = {map:'map',now:'now',shipped:'shipped-list',next:'next'};
let current, data, observer, issues = [];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
function movement() {
  const stopped = store.get('stop-motion');
  document.documentElement.classList.toggle('reduce-motion',!!stopped || reduce.matches);
  if ($('stop-motion')) $('stop-motion').textContent = stopped ? 'Start the movement' : 'Stop the movement';
}
reduce.addEventListener('change',movement);
function refresh(issue) {
  if (issue) issues.push(issue);
  const l = data.look;
  names();
  const colours = l.vars[header.style.colorScheme];
  const finishes = ['done','done2','done3','done4','done5'].filter(k => k in colours);
  if (finishes.length > 1 || document.querySelector('button[data-finish]')) {
    document.querySelectorAll('#map button.done').forEach((cell,i) => {
      cell.dataset.finish = finishes[i%finishes.length];
    });
  }
  const problems = [...l.problems,...issues,...judge(l)];
  notice({...l,problems});
  observer?.takeRecords();
}
function paint(el,l) {
  const theme = l.scheme === 'both' ? modes.matches ? 'dark' : 'light' : l.scheme;
  el.style.colorScheme = theme;
  for (const [key,value] of Object.entries(l.vars[theme])) el.style.setProperty('--'+key,value);
  if (l.from === 'name') el.dataset.pattern = l.pattern;
  else delete el.dataset.pattern;
  el.dataset.shape = l.map.shape;
  return theme;
}
export function home(d) {
  data = d;
  for (const a of document.querySelectorAll('.projects a')) {
    const p = d.projects.find(x => a.getAttribute('href') === x.slug+'.html');
    if (!p?.look) continue;
    a.querySelector('.sample')?.remove();
    const el = document.createElement('span');
    el.className = 'sample';
    el.setAttribute('aria-hidden','true');
    const colours = p.look.vars[paint(el,p.look)];
    if (p.look.mark) {
      const img = new Image();
      img.src = p.look.mark;
      el.append(img);
    }
    const strip = document.createElement('span');
    strip.className = 'swatches';
    for (const state of ['done','doing','todo']) {
      const cell = document.createElement('i');
      cell.className = 'c '+state;
      // A map on a coloured band may have edges meant for another paper.
      const edge = state+'-edge';
      if (ratio(colours[edge],colours.page)<3)
        cell.style.setProperty('--'+edge,pen(colours.page));
      strip.append(cell);
    }
    el.append(strip);
    a.prepend(el);
  }
}

function names() {
  for (const [k,id] of Object.entries(parts)) {
    const title = $(id)?.querySelector('h2');
    if (!title || k === 'map' && !data.cards.length) continue;
    title.dataset.original ??= title.textContent;
    const text = data.look.words[k] || title.dataset.original;
    if (text !== title.textContent) title.textContent = text;
  }
}
function notice(l) {
  let el = $('look-note');
  if (!el) {
    el = document.createElement('footer');
    el.id = 'look-note';
    el.className = 'in';
    $('main').after(el);
  }
  // Keep the disclosure and stop button in place while a reader uses them.
  invite(el,data.ask,l.off);
  let details = el.querySelector('details');
  const button = $('stop-motion');
  if (l.problems.length) {
    if (!details) {
      details = document.createElement('details');
      details.innerHTML = '<summary>Changes to this look</summary><div></div>';
      el.insertBefore(details,button);
    }
    // Leave selected text alone when a tick repeats the same advice.
    const list = details.lastChild, lines = [...new Set(l.problems)];
    if (lines.length !== list.childElementCount || lines.some((s,i)=>s!==list.children[i].textContent)) {
      list.replaceChildren(...lines.map(text => {
        const p = document.createElement('p');
        p.textContent = text;
        return p;
      }));
    }
  } else details?.remove();
  if (l.moves && !button) {
    const stop = document.createElement('button');
    stop.id = 'stop-motion';
    stop.onclick = () => { store.set('stop-motion',!store.get('stop-motion')); movement(); };
    el.append(stop);
  } else if (!l.moves) button?.remove();
  movement();
  el.hidden = !el.childNodes.length;
}
function dress() {
  const l = data.look;
  current = JSON.stringify([l.version,l.problems,data.links,data.ask]);
  document.body.classList.add('dressed');
  if (header.contains($('live'))) header.after($('live'));
  header.classList.add('look-part');
  const mode = paint(header,l);
  header.querySelector('.banner')?.remove();
  header.querySelector('.links')?.remove();
  $('about').insertAdjacentHTML('afterend',links(data.links));
  const url = (mode === 'dark' && l.top.dark) || l.top.picture || l.top.dark;
  header.dataset.place = url ? l.top.place || 'behind' : '';
  if (url) {
    const img = new Image();
    img.alt = '';
    img.className = 'banner';
    img.src = url;
    img.style.objectPosition = l.top.focus || 'center';
    header.style.setProperty('--height',(l.top.height || 240)+'px');
    header.prepend(img);
  }
  for (const [k,id] of Object.entries(parts)) {
    const el = $(id);
    if (!el) continue;
    paint(el,l);
    el.classList.add('look-part');
    el.classList.toggle('band',l.bands.includes(k));
    el.dataset.frame = l.frames;
    el.style.setProperty('--paper',l.backdrop ? 'url("'+l.backdrop+'")' : 'none');
  }
  paint($('box'),l);
  for (const el of document.querySelectorAll('.look-part,#box')) {
    const h = l.headings;
    el.dataset.heading = h.style;
    el.dataset.headingSize = h.size;
    el.dataset.motion = l.movement;
    el.style.setProperty('--heading-weight',h.weight || 'bold');
    el.style.setProperty('--spacing',h.spacing+'px');
    el.style.setProperty('--tilt',-h.tilt+'deg');
    el.style.setProperty('--mark',l.mark ? 'url("'+l.mark+'")' : 'none');
    for (const k of ['head','body','figures']) el.style.setProperty('--'+k,families[l.type[k]] || (k === 'figures' ? families.mono : families.sans));
  }
  const map = $('map');
  map.dataset.gap = l.map.gap;
  map.dataset.cut = l.map.cut;
  map.style.setProperty('--size',l.map.size+'px');
  for (const k of states) map.style.setProperty('--draw-'+k,'none');
  const batch = issues = [];
  if (Object.keys(l.drawings).length) {
    drawingsReadable(l.drawings,l.vars[mode]).catch(() => false).then(ok => {
      if (issues !== batch) return; // A newer look or device scheme won.
      if (!ok) return refresh('Left out the card drawings. Use small marks on clear backgrounds so the colours show.');
      for (const [state,url] of Object.entries(l.drawings)) map.style.setProperty('--draw-'+state,'url("'+url+'")');
      refresh();
    });
  }
  fonts(l,refresh);
}

export function project(d) {
  if (!d.look) return;
  data = d;
  const changed = current !== JSON.stringify([d.look.version,d.look.problems,d.links,d.ask]);
  if (changed) dress();
  $('map').dataset.label = d.cards.length > 120 && d.look.map.label === 'title' ? 'number' : d.look.map.label;
  if (changed || observer?.takeRecords().length) refresh();
  if (!observer) {
    observer = new MutationObserver(() => refresh());
    // Scores and the breadcrumb are replaced inside the header on every
    // tick. The gallery can reveal its progress note without replacing it.
    for (const part of document.querySelectorAll('.look-part')) {
      // Map redraws replace its children. Hover only changes the hint text.
      observer.observe(part,{childList:true,subtree:part.id!=='map',attributeFilter:['hidden']});
    }
  }
  observer.takeRecords();
}
modes.addEventListener('change',() => { if (data) slug ? (dress(),refresh()) : home(data); });
window.addEventListener('resize',() => { if (slug && data?.look.sheet) refresh(); });

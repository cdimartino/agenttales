import { createHash } from 'node:crypto';
import { filter } from './looks/css.js';
import { home } from './config.js';
import { asset, folder } from './looks/files.js';
import { quiet, pairs } from './looks/quiet.js';
import { base, companion, mend, states } from '../web/looks/colour.js';
import { calm } from './words.js';

const cache = new WeakMap();
const sections = ['map','now','shipped','next'];
export const settings = 'name about links scheme colours headings movement type top backdrop mark map drawings frames bands words'.split(' ');
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const safe = s => typeof s === 'string' && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s);
const mixedWithLatin = /[\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Cherokee}\p{Script=Armenian}\p{Script=Lisu}\p{Script=Coptic}]/u;
function line(s,n) {
  if (typeof s !== 'string' || s.length > n) return false;
  // Joiners are part of some spellings. Only exempt them in display text.
  if (!safe(s.replace(/[\u200c\u200d]/g,'')) || calm(s) !== s) return false;
  // Compare the underlying letters. Keep the original spelling for display.
  const text = s.normalize('NFKD').replace(/[\p{M}\p{Default_Ignorable_Code_Point}]/gu,'').trim()
    .replace(/ɡ/giu,'g').replace(/ɑ/giu,'a').replace(/[ıɩ]/giu,'i');
  if (!text || /waiting|needs?\s*you|question|answer|reply\s*here|send|feedback|agenttales/i.test(text)) return false;
  // Block lookalike substitutions within words while allowing bilingual labels.
  return text.split(/[^\p{L}]+/u).every(word => !/\p{Script=Latin}/u.test(word) || !mixedWithLatin.test(word));
}
const filename = s => typeof s === 'string' && /^[\w-]{1,80}\.[a-z0-9]{2,5}$/.test(s);
function reason(e) { return e.code ? 'Could not read this file or folder.' : e.message; }

function load(source, slug, look, files) {
  let d;
  try { d = JSON.parse(source.read('look.json',32000).toString('utf8').replace(/^\uFEFF/,'')); }
  catch (e) { throw new Error('look.json: '+(e instanceof SyntaxError ? 'Check the JSON.' : reason(e))); }
  if (!object(d)) throw new Error('look.json needs an object.');
  const bad = k => {
    if (look.problems.length < 30) look.problems.push('look.json: check '+k+'. Left it out.');
  };
  function fields(o, keys, parent) {
    if (o === undefined) return {};
    if (!object(o)) { bad(parent); return {}; }
    for (const k of Object.keys(o)) if (!keys.includes(k)) bad(/^[\w-]{1,40}$/.test(k) ? k : parent);
    return o;
  }
  function file(name,font = false,repeated = false) {
    if (!filename(name)) return;
    try {
      const f = files.get(name) || asset(source,name,font);
      if (font !== f.type.startsWith('font/')) return;
      if (repeated && (f.work > 256 || f.dashes > 1000))
        throw new Error('Simplify the drawing or use fewer clips and dashes for repeated pictures.');
      files.set(name,f);
      if (f.range) look.ranges[name] = f.range;
      return '/look/'+slug+'/'+name+'?v='+look.version;
    } catch (e) { look.problems.push(name+': '+reason(e)); }
  }
  fields(d,settings,'settings');
  for (const [k,n] of [['name',60],['about',240]]) if (k in d) {
    if (line(d[k],n)) look[k] = d[k]; else bad(k);
  }
  if ('links' in d) {
    if (!Array.isArray(d.links) || d.links.length > 6) bad('links');
    else look.links = d.links.flatMap(x => {
      const url = x?.url;
      if (line(x?.label,40) && safe(url) && url.length <= 2048 && /^https?:\/\//.test(url) && URL.canParse(url))
        return [{ label:x.label, url }];
      bad('links');
      return [];
    });
  }
  const map = fields(d.map,['shape','label','size','gap','cut'],'map');
  const top = fields(d.top,['place','height','focus','picture','dark'],'top');
  function set(out, input, k, ok) {
    if (!(k in input)) return;
    if (ok(input[k])) out[k] = input[k]; else bad(k);
  }
  const one = choices => v => choices.split(' ').includes(v);
  const within = (a,b) => v => Number.isInteger(v) && v >= a && v <= b;
  set(look,d,'scheme',one('light dark both'));
  set(look,d,'frames',one('plain card print tape screen tag'));
  set(look,d,'bands',v => Array.isArray(v) && v.length <= 4 && v.every(k => sections.includes(k)));
  set(look.map,map,'shape',one('cells tiles wall rack comb track'));
  set(look.map,map,'label',one('none number title'));
  set(look.map,map,'size',within(24,64));
  set(look.map,map,'gap',one('close normal wide'));
  set(look.map,map,'cut',one('plain slant'));
  set(look,d,'movement',one('none drift bob'));
  look.moves = look.movement !== 'none';
  const h = fields(d.headings,['style','size','spacing','tilt','weight'],'headings');
  set(look.headings,h,'style',one('plain label line mark'));
  set(look.headings,h,'size',one('normal large'));
  set(look.headings,h,'weight',v => within(400,900)(v) && v%100 === 0);
  for (const k of ['spacing','tilt']) set(look.headings,h,k,within(0,2));
  set(look.top,top,'place',one('above behind beside'));
  set(look.top,top,'height',within(120,320));
  set(look.top,top,'focus',v => safe(v) && /^(100|\d\d?)% (100|\d\d?)%$/.test(v));
  const words = fields(d.words,sections,'words');
  for (const k of sections) set(look.words,words,k,v => line(v,40));
  for (const [input,out,keys] of [[d,look,['backdrop','mark']],[top,look.top,['picture','dark']],
    [fields(d.drawings,states,'drawings'),look.drawings,states]]) {
    for (const k of keys) if (k in input) {
      const url = file(input[k],false,out === look.drawings);
      if (url) out[k] = url; else bad(k);
    }
  }
  const roles = ['head','body','figures'], type = fields(d.type,roles,'type');
  for (const k of roles) if (k in type) {
    if (one('sans serif rounded mono slab narrow')(type[k])) look.type[k] = type[k];
    else {
      const url = file(type[k],true);
      if (url) look.fonts[k] = url; else bad(k);
    }
  }
  if (source.entries.has('look.css')) {
    try {
      const result = filter(source.read('look.css',64000).toString(),name => file(name,false,true),look.headings.style==='label');
      look.sheet = result.sheet;
      look.problems.push(...result.problems);
    } catch (e) { look.problems.push('look.css: '+reason(e)); }
  }
  const palette = [...Object.keys(base.light),'title','label','label-ink'];
  const colour = v => safe(v) && /^#([a-f\d]{3}){1,2}$/i.test(v);
  const colours = fields(d.colours,['light','dark'],'colours');
  for (const mode of ['light','dark']) {
    const c = fields(colours[mode] ?? colours[mode === 'light' ? 'dark' : 'light'],palette,mode);
    const input = {};
    for (const k of palette) {
      if (k !== 'done' || !Array.isArray(c.done)) set(input,c,k,colour);
      else if (!c.done.length || c.done.length>5 || !c.done.every(colour)) bad(k);
      else c.done.forEach((value,i) => { input[i ? 'done'+(i+1) : 'done'] = value; });
    }
    if (colours[mode] == null) {
      for (const k of Object.keys(input)) input[k] = companion(input[k]);
    }
    look.vars[mode] = mend({top:look.vars[mode].top,...input},mode,look.bands.includes('map'),look.problems);
  }
}

function get(project, all = [project]) {
  const n = pairs(all).get(project.key) ?? 0;
  try {
    const own = folder(home(),'looks',project.slug);
    if (own?.entries.get('off')?.isFile()) return { look:{ ...quiet(n), off:true } };
    const source = own?.entries.has('look.json') ? own : project.path && folder(project.path,'.agenttales','look');
    if (!source) return { look:quiet(n) };
    const stamp = JSON.stringify([project.slug,n,source.dir,source.stamp]);
    const old = cache.get(project);
    if (old?.stamp === stamp) return old;
    const files = new Map(), look = quiet(n);
    look.from = source === own ? 'yours' : 'project';
    look.version = createHash('sha256').update(stamp).digest('hex').slice(0,16);
    load(source,project.slug,look,files);
    const entry = { stamp, files, look };
    cache.set(project,entry);
    return entry;
  } catch (e) {
    const look = quiet(n);
    look.problems.push(reason(e));
    return { look };
  }
}

export const lookFor = (project,all) => get(project,all).look;
export const lookFile = (project,all,name) => get(project,all).files?.get(name);

export function sendLook(url,watch,send) {
  const match = /^\/look\/([\w-]+)\/([\w-]+\.[a-z0-9]+)$/.exec(url);
  const project = match && watch.state.get(match[1])?.project;
  const f = project && lookFile(project,watch.projects(),match[2]);
  if (!f) return send(404,'text/plain','No such look file');
  send(200,f.type,f.body,{'Content-Security-Policy':"sandbox; default-src 'none'; style-src 'unsafe-inline'"});
}

export function request(command, slug) {
  return 'Run `' + command + ' look start ' + slug + '` and follow what it prints to make ' +
    (slug === '--all' ? 'a different look for each project without one' : 'a look for this project') + ' in AgentTales.';
}

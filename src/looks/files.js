import fs from 'node:fs';
import path from 'node:path';
import { size } from '../shipped.js';
import { rgb } from '../../web/looks/colour.js';

function refuse(reason) { throw new Error(reason); }
export function folder(root, ...parts) {
  // Configured home and project roots may be aliases. Walk every
  // component below them without following links.
  let dir = root;
  for (const part of parts) {
    dir = path.join(dir,part);
    const stat = fs.lstatSync(dir,{throwIfNoEntry:false});
    if (!stat) return;
    if (!stat.isDirectory()) refuse('Use a plain folder without links.');
  }
  const listing = fs.opendirSync(dir), entries = new Map();
  try {
    for (let f; (f = listing.readSync());) {
      if (entries.size === 40) refuse('Keep at most 40 files in the look folder.');
      entries.set(f.name, fs.lstatSync(path.join(dir,f.name)));
    }
  } finally { listing.closeSync(); }
  const stamp = JSON.stringify([...entries].map(([name,s]) => [name,s.ino,s.size,s.mtimeMs,s.ctimeMs]));
  let total = 0;
  function read(name, limit) {
    const s = entries.get(name);
    if (!s?.isFile() || s.nlink !== 1) refuse('Use a plain file in this folder, without links.');
    if (s.size > limit || total + s.size > 4e6) refuse('File too large for this look.');
    total += s.size;
    const fd = fs.openSync(path.join(dir,name), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const actual = fs.fstatSync(fd);
      // As in src/import.js, Node 22 on Windows can report different devices by path and by handle.
      const changed = process.platform === 'win32' ? actual.birthtimeMs !== s.birthtimeMs : actual.dev !== s.dev;
      if (actual.ino !== s.ino || changed || !actual.isFile()) refuse('File changed while reading.');
      const body = Buffer.alloc(s.size);
      if (fs.readSync(fd,body) !== s.size) refuse('File changed while reading.');
      return body;
    } finally { fs.closeSync(fd); }
  }
  return { dir, stamp, entries, read };
}

const tags = new Set('svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop clipPath title desc'.split(' '));
const attrs = new Set(('xmlns viewBox preserveAspectRatio id transform x y width height x1 x2 y1 y2 cx cy rx ry r fx fy d points ' +
  'fill fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray opacity fill-opacity stroke-opacity ' +
  'gradientUnits gradientTransform offset stop-color stop-opacity clip-path clip-rule').split(' '));

const shapes = new Set('path rect circle ellipse line polyline polygon'.split(' '));
const numeric = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const coordinates = new Set(('viewBox x y width height x1 x2 y1 y2 cx cy rx ry r fx fy d points '+
  'transform gradientTransform stroke-width stroke-dasharray').split(' '));

// A short file can describe millions of dashes. Only allow them directly on
// straight, absolute paths. Twice the sum of their coordinates bounds the
// total length (each endpoint contributes to at most two adjacent segments).
function dashCost(path,dashes) {
  const steps = dashes.trim().split(/[\s,]+/);
  if (!path || /[^MLHVZ\d.,+\s-]/.test(path) || steps.length > 16 ||
      steps.some(s => !/^\d+(?:\.\d+)?$/.test(s) || +s < 1))
    refuse('Use dashes of at least one unit directly on straight M, L, H, V paths.');
  const length = (path.match(numeric) || []).reduce((sum,x) => sum+2*Math.abs(+x),0);
  return Math.ceil(length / Math.min(...steps.map(Number)));
}

function drawing(text) {
  const invalid = () => refuse('Use a simple SVG with no scripts, styles or outside files.');
  if (/[&\\!?\x00-\x08]/.test(text)) invalid();
  let count = 0, pos = 0, dashes = 0;
  const stack = [], colours = [];
  let clipShapes = 0, clips = 0;
  for (const token of text.matchAll(/<([^<>]+)>/g)) {
    if (text.slice(pos,token.index).trim() && !['title','desc'].includes(stack.at(-1))) invalid();
    pos = token.index + token[0].length;
    const s = token[1];
    if (s.startsWith('/')) {
      if (s.slice(1).trim() !== stack.pop()) invalid();
      continue;
    }
    const tag = /^\w+/.exec(s)?.[0];
    if (!tags.has(tag)) refuse('Uses <'+(tag?.slice(0,30) || '…')+'>. Draw the shape itself instead.');
    if (!stack.length && (count || tag !== 'svg')) invalid();
    if (++count > 4000 || stack.length > 32) refuse('Simplify the drawing.');
    const fields = /\s+([\w-]+)\s*=\s*(["'])([^"']*)\2/y;
    let i = tag.length, match;
    const seen = new Map();
    while ((fields.lastIndex = i, match = fields.exec(s))) {
      i = fields.lastIndex;
      const [,key,,v] = match;
      if (!attrs.has(key) || seen.has(key)) invalid();
      seen.set(key,v);
      if (coordinates.has(key) && (v.match(numeric) || []).some(x => Math.abs(+x)>10000))
        refuse('Keep drawing coordinates within 10,000 units.');
      if (key === 'clip-path' && (!shapes.has(tag) || stack.includes('clipPath')))
        refuse('Clip individual shapes only. Do not clip another clip path.');
      if (key === 'xmlns') { if (v !== 'http://www.w3.org/2000/svg') invalid(); continue; }
      if (['fill','stroke','stop-color','clip-path'].includes(key)) {
        if (/^#(?:[a-f\d]{3}){1,2}$/i.test(v)) colours.push(rgb(v));
        else if (!/^(none|url\(#[\w-]+\))$/.test(v)) invalid();
      } else if (!/^[\w.,%+\s()-]*$/.test(v) || /url/i.test(v)) invalid();
    }
    if (seen.has('clip-path')) clips++;
    // One element can contain thousands of segments. Strokes and
    // translucent layers also add painting work on every card.
    const geometry = (seen.get('d') || '')+' '+(seen.get('points') || '');
    const extra = Math.floor((geometry.match(numeric)?.length || 0)/8)
      + Number(seen.has('stroke')) + Number(seen.has('opacity'));
    count += extra;
    if (shapes.has(tag) && stack.includes('clipPath')) clipShapes += 1 + extra;
    if (seen.has('stroke-dasharray')) {
      dashes += dashCost(tag === 'path' && seen.get('d'),seen.get('stroke-dasharray'));
      if (dashes > 12000) refuse('Shorten dashed lines or use longer dashes.');
    }
    if (shapes.has(tag) && !seen.has('fill') || tag === 'stop' && !seen.has('stop-color'))
      colours.push([0,0,0]);
    if (s.slice(i).trim() === '') stack.push(tag);
    else if (s.slice(i).trim() !== '/') invalid();
  }
  if (!count || stack.length || text.slice(pos).trim()) invalid();
  // A small definition may be repainted many times, even when it comes
  // after its uses. Budget as if every clip used every clipping shape.
  const work = count + clips*clipShapes;
  if (work > 4000) refuse('Simplify the drawing or use fewer clips.');
  const range = colours.length ? [Math.min,Math.max].map(fn => [0,1,2].map(i => fn(...colours.map(c => c[i])))) : ['#000','#fff'];
  return {range,work,dashes};
}

const signatures = { woff:'wOFF', woff2:'wOF2', ttf:'\x00\x01\x00\x00', otf:'OTTO' };
export function asset(source,name,font) {
  const ext = name.split('.').at(-1);
  if (font) {
    if (!Object.hasOwn(signatures,ext)) refuse('Choose a local font file.');
    const body = source.read(name,600000);
    if (body.length < 32 || body.toString('latin1',0,4) !== signatures[ext]) refuse('Invalid font.');
    return { body,type:'font/'+ext };
  }
  if (ext === 'svg') {
    const body = source.read(name,200000);
    return { body,type:'image/svg+xml',...drawing(body.toString()) };
  }
  const body = source.read(name,1500000);
  const valid = ext === 'png' && body.toString('hex',0,8) === '89504e470d0a1a0a' && !body.includes('acTL')
    || ext === 'jpg' && body.readUInt16BE(0) === 0xffd8
    || ext === 'webp' && body.toString('ascii',0,4) === 'RIFF' && body.toString('ascii',8,12) === 'WEBP'
      && !(body[20] & 2 && body.includes('VP8X')) && !body.includes('ANIM');
  const [w,h] = valid && size(body) || [];
  if (!w || !h || w*h > 12e6) refuse('Use a still PNG, JPG or WebP under 12 megapixels.');
  return { body, type:'image/'+(ext === 'jpg' ? 'jpeg' : ext),range:['#000','#fff'] };
}

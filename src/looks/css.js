// A look may paint these places. The page owns every dimension, the
// contents of pictures, the five states and all movement.
export const parts = ['header','#map','#now','#next','#shipped-list'];
const box = ['color','background','background-color','background-image','background-size',
  'background-position','border-color','border-radius','box-shadow'];
const card = ['border-radius','box-shadow'];
const picture = ['border-radius'];
export const places = {
  ...Object.fromEntries('h1 h2 h3 p small b a #title #about #pick .fig .links'.split(' ').map(k=>[k,['color']])),
  '.slats i':box, '.group':box, '.cells':box, '.pic':box, '.shipped li':box, 'h2.label':box,
  '#map .c':card, '.banner':picture, '#shipped-list img':picture, '#shipped-list video':picture,
};
const states = ['.done','.doing','.waiting','.todo','.planned'];
const names = new Set([...Object.keys(places).flatMap(s=>s.split(' ')),...states]);
const simple = s => names.has(s) && !parts.includes(s) && s!=='h2.label';

function selector(text,label) {
  if (text.length>240) return;
  const bits = text.split(/\s+/), path = [];
  if (bits.length>8) return;
  const root = parts.includes(bits[0]) ? bits.shift() : '';
  for (const [i,bit] of bits.entries()) {
    if (bit==='>' && (i || root) && i<bits.length-1 && bits[i-1]!=='>') continue;
    const base = /^[.#]?[\w-]+/.exec(bit)?.[0];
    if (!simple(base)) return;
    path.push(base);
    const test = /(\.[\w-]+)|:(?:first-child|last-child|nth-child\([0-9n+-]{1,10}\))|:(?:is|not)\(([.#]?[\w-]+)\)/y;
    let at = base.length;
    while (at<bit.length) {
      test.lastIndex = at;
      const m = test.exec(bit);
      if (!m || m[1] && (base!=='.c' || !states.includes(m[1])) || m[2] && !simple(m[2])) return;
      at = test.lastIndex;
    }
  }
  const last = path.at(-1);
  let place = last;
  if (last==='h2' && label) place = 'h2.label';
  if (last==='i' || last==='li') place = path.slice(-2).join(' ');
  if (['img','video','.c'].includes(last)) place = root+' '+last;
  if (!Object.hasOwn(places,place)) return;
  // A card selector must never reach a key symbol.
  if (place==='#map .c') bits[bits.length-1] += ':where(button)';
  // Anchor even a short selector like h2. The scope and live-line
  // exclusions give it priority over ordinary page and map defaults.
  bits.unshift(root==='header' ? ':scope:is(header)' : ':scope'+root);
  return {css:bits.join(' ')+':not(.look-part):not(#live)',place};
}

const colour = /^(?:#[\da-fA-F]{3,4}|#[\da-fA-F]{6}(?:[\da-fA-F]{2})?|[A-Za-z]+|var\(--(?:ink|page|link|accent|panel|top|top-ink|soft|line|done|doing|waiting|planned|todo|on-accent|label|label-ink|title)\)|(?:rgb|rgba|hsl|hsla)\([\d.% ,+-]+\))$/;
function image(v,file) {
  const local = /^url\(([\w-]+\.[a-z0-9]+)\)$/.exec(v);
  if (local) {
    const url = file(local[1]);
    return url && 'url("'+url+'")';
  }
  if (!/^(?:repeating-)?(?:linear|radial)-gradient\(/.test(v)) return;
  // One gradient only. Inside it allow simple colour stops, not functions
  // that can turn a string into a request.
  const body = v.slice(v.indexOf('(')+1,-1);
  if (!v.endsWith(')') || /[()]/.test(body) || /[^\w#.,% -]/.test(body)) return;
  return v;
}

function value(place,key,v,file) {
  if (!v || v.length>400 || !places[place].includes(key)) return;
  // Changing the ink for contrast must not change the paper with it.
  if ((key==='background' || key==='background-color') && /^currentcolor$/i.test(v)) return;
  const cell = place==='#map .c';
  if (key==='background' || key==='background-image') {
    if (v==='none' || key==='background' && colour.test(v)) return v;
    return image(v,file);
  }
  if (key==='box-shadow') {
    if (v==='none') return v;
    const m = /^(-?\d{1,2})(?:px)?\s+(-?\d{1,2})(?:px)?\s+(?:(\d{1,2})(?:px)?\s+)?(?:(\d{1,2})(?:px)?\s+)?(.+)$/.exec(v);
    if (!m || !colour.test(m[5])) return;
    const reach = Math.max(Math.abs(+m[1]),Math.abs(+m[2])) + Number(m[3]||0) + Number(m[4]||0);
    if (reach <= (cell ? 6 : 10)) return v;
    return;
  }
  if (key==='border-radius') {
    const corners = v.split(/\s+/);
    if (corners.length<=4 && corners.every(x => x==='0' || (cell ? /^\d{1,4}(px|%)$/ : /^(?:\d|1[0-2])px$/).test(x))) return v;
    return;
  }
  if (key==='background-position' || key==='background-size') {
    const pair = v.split(/\s+/);
    if (pair.length<=2 && pair.every(x=>/^(?:-?\d{1,4}(?:px|%)|0|left|right|top|bottom|center|cover|contain|auto)$/.test(x))) return v;
    return;
  }
  if (colour.test(v)) return v;
}

// Split only at unquoted syntax. Comments separate tokens. Unbalanced input
// cannot absorb a closing brace inserted by us.
function scan(text) {
  const tokens = [], re = /\/\*[\s\S]*?\*\/|"[^"\\\n]*"|[{};]|[^"/{};]+|./gy;
  let line = 1, word = '', m;
  while ((m = re.exec(text))) {
    const x = m[0];
    if (x === '"' || (x === '/' && text[re.lastIndex] === '*'))
      throw new Error('Unclosed string or comment on line '+line);
    if (x === ';' || x === '{' || x === '}') {
      tokens.push({word:word.trim(),end:x,line});
      word = '';
    } else word += x.startsWith('/*') ? ' ' : x;
    line += x.split('\n').length-1;
  }
  if (word.trim()) throw new Error('Unfinished rule');
  return tokens;
}

export function filter(text,file = () => undefined,label = false) {
  const problems = [];
  let at = 0, rules = 0, tokens;
  function bad(t,what) {
    const hint = /^(padding|margin|font|grid|gap|display|rotate|animation|transform|translate|scale|width|height)/.test(what)
      ? ' The page sets sizes and movement. See headings, map and frames in look.json.' : '';
    if (problems.length < 25) problems.push('look.css line '+t.line+': left out '+what+'.'+hint);
  }
  function block(depth = 0) {
    let sheet = '', source = '';
    while (at < tokens.length) {
      const t = tokens[at++], head = t.word;
      if (t.end === '}' && !head && depth) return { sheet, source };
      if (t.end !== '{') { bad(t,'a rule'); continue; }
      if (++rules > 400) throw new Error('Keep to 400 rules');
      const media = /^@media \((?:(?:min|max)-width: *\d{1,4}px|prefers-color-scheme: *(?:light|dark))\)$/.test(head);
      if (media && !depth) {
        const inner = block(1);
        if (inner.sheet) {
          sheet += head+'{'+inner.sheet+'}';
          source += head+'{'+inner.source+'}';
        }
        continue;
      }
      const s = selector(head,label);
      let declarations = '', original = '', nested = 0, closed = false;
      while (at < tokens.length) {
        const d = tokens[at++];
        if (d.end === '{') nested++;
        if (nested) { if (d.end === '}') nested--; continue; }
        if (s && d.word) {
          const i = d.word.indexOf(':'), k = d.word.slice(0,i).trim(), v = d.word.slice(i+1).trim();
          const result = i > 0 && value(s.place,k,v,file);
          if (result) {
            declarations += k+':'+result+';';
            original += k+':'+v+';';
          } else bad(d,/^[a-z-]{1,32}$/.test(k) ? k : 'a declaration');
        }
        if (d.end === '}') { closed = true; break; }
      }
      if (!closed) throw new Error('Missing closing brace');
      if (!s || !declarations) { bad(t,'a rule'); continue; }
      sheet += s.css+'{'+declarations+'}';
      source += head+'{'+original+'}';
    }
    if (depth) throw new Error('Missing closing brace');
    return { sheet, source };
  }
  try {
    tokens = scan(text);
    const {sheet,source} = block();
    return { sheet:sheet && '@scope (.look-part) to (#live){'+sheet+'}',source,problems };
  } catch (e) {
    return { sheet:'',source:'',problems:['look.css: '+e.message+'.'] };
  }
}

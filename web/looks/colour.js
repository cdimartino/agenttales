// Shared by the folder reader, the browser and the contrast tests. Opaque sRGB.
export const states = ['done', 'doing', 'waiting', 'todo', 'planned'];
export const base = {
  light: { page:'#ffffff', panel:'#f1f5f9', ink:'#142235', soft:'#465568', link:'#174e89', line:'#c4ceda',
    top:'#20425c', 'top-ink':'#fff', band:'#e9eff6', 'band-ink':'#142235', accent:'#245595', 'on-accent':'#fff',
    done:'#196252', doing:'#4054ae', waiting:'#a33b04', todo:'#d7e3ed', planned:'#9dacbd' },
  dark: { page:'#101720', panel:'#192634', ink:'#f1f6ff', soft:'#b3c4d7', link:'#91caff', line:'#405064',
    top:'#172f47', 'top-ink':'#fff', band:'#1b2937', 'band-ink':'#eef4ff', accent:'#a2d1ff', 'on-accent':'#000',
    done:'#65d4a9', doing:'#92a3ff', waiting:'#ffae59', todo:'#45556b', planned:'#889397' },
};
export const rgb = c => Array.isArray(c) ? c : (c.length === 4 ? [...c.slice(1)].map(x => x+x) : c.slice(1).match(/../g)).map(x => parseInt(x, 16));
const linear = c => rgb(c).map(v => (v /= 255) <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
const lum = c => { const [r,g,b] = linear(c); return .2126*r + .7152*g + .0722*b; };
export function ratio(a,b) {
  const x = lum(a)+.05, y = lum(b)+.05;
  return Math.max(x/y, y/x);
}
export function readable(c, range, minimum = 4.5) {
  const y = lum(c)+.05, levels = range.map(v => lum(v)+.05);
  return Math.min(...levels) >= y*minimum || y >= Math.max(...levels)*minimum;
}

function lab(c) {
  const [r,g,b] = linear(c);
  const l = Math.cbrt(.41222147*r+.53633254*g+.05144599*b);
  const m = Math.cbrt(.2119035*r+.68069955*g+.10739696*b);
  const s = Math.cbrt(.08830246*r+.28171884*g+.6299787*b);
  return [.21045426*l+.79361779*m-.00407205*s, 1.9779985*l-2.42859221*m+.45059371*s, .02590404*l+.78277177*m-.80867577*s];
}
export function distance(x,y) {
  const [l,a,b] = lab(x), [L,A,B] = lab(y);
  return Math.hypot(l-L,a-A,b-B);
}
export function colour(L,a,b) {
  const l = (L+.39633778*a+.21580376*b)**3, m = (L-.10556135*a-.06385417*b)**3, s = (L-.08948418*a-1.29148555*b)**3;
  return '#' + [4.07674166*l-3.30771159*m+.23096993*s, -1.268438*l+2.6097574*m-.3413194*s, -.00419609*l-.70341861*m+1.7076147*s]
    .map(v => Math.round(255*Math.max(0, Math.min(1, v <= .0031308 ? 12.92*v : 1.055*v**(1/2.4)-.055))).toString(16).padStart(2,'0')).join('');
}
export function companion(c) {
  const [l,a,b] = lab(c);
  return colour(1-l,a,b);
}
export const pen = bg => ratio(bg,'#000') > ratio(bg,'#fff') ? '#000' : '#fff';
function nearest(c, ok) {
  if (ok(c)) return c;
  const [l,a,b] = lab(c);
  for (let i=1; i<=100; i++) for (const L of [l-i/100,l+i/100]) {
    if (L < 0 || L > 1) continue;
    const candidate = colour(L,a,b);
    if (ok(candidate)) return candidate;
  }
  return ['#fff','#000'].find(ok);
}

export function mend(input, mode, band, problems) {
  const v = { ...base[mode], ...input }, paper = band ? 'band' : 'page';
  v.title ??= v['top-ink'];
  v.label ??= v.accent;
  v['label-ink'] ??= v['on-accent'];
  function note(k, bg, to, action = 'Now') {
    problems.push(`look.json: ${k} (${v[k]}) in ${mode} was faint on ${bg} (${ratio(v[k],v[bg]).toFixed(1)} to 1). ${action} ${to}.`);
  }
  for (const k of ['ink','soft','link']) {
    const ok = c => ['page','panel'].every(bg => ratio(c,v[bg]) >= 4.6);
    if (!nearest(v[k],ok) && v.panel !== v.page) {
      problems.push(`look.json: panel in ${mode} changed to ${v.page} so words read on both papers.`);
      v.panel = v.page;
    }
  }
  for (const [k,...papers] of [['ink','page','panel'],['soft','page','panel'],['link','page','panel'],
    ['top-ink','top'],['band-ink','band'],['on-accent','accent'],['title','top'],['label-ink','label']]) {
    const bg = papers.find(bg => ratio(v[k],v[bg]) < 4.6);
    if (!bg) continue;
    // Mid-grey can be at most 4.58 to 1 against either black or white.
    const next = nearest(v[k], c => papers.every(b => ratio(c,v[b]) >= 4.6)) || pen(v[bg]);
    if (next === v[k]) continue;
    note(k,bg,next);
    v[k] = next;
  }
  for (const [i,k] of states.entries()) {
    const next = nearest(v[k], c => states.slice(0,i).every(s => distance(v[s],c) >= .15));
    if (!next) {
      problems.push(`look.json: switched to the plain card colours in ${mode} to tell them apart.`);
      for (const s of states) v[s] = base[mode][s];
      break;
    }
    if (v[k] !== next) problems.push(`look.json: ${k} in ${mode} changed from ${v[k]} to ${next} to tell cards apart.`);
    v[k] = next;
  }
  const variants = ['done2','done3','done4','done5'].filter(k => k in v);
  for (const k of variants) {
    const next = nearest(v[k], c => states.slice(1).every(s => distance(v[s],c) >= .15)) || v.done;
    if (next !== v[k]) problems.push(`look.json: ${k} in ${mode} changed to ${next} to tell cards apart.`);
    v[k] = next;
  }
  for (const k of [...states,...variants]) {
    v['on-'+k] = pen(v[k]);
    const edge = nearest(v[k], c => ratio(c,v[paper]) >= 3.2);
    if (edge !== v[k] && (input[k] || input[paper] === v[k])) note(k,paper,edge,'Added an edge of');
    v[k+'-edge'] = edge;
  }
  // When the rim carries the contrast, keep it continuous even on a tilted card.
  v['planned-border'] = v.planned === v['planned-edge'] ? 'dashed' : 'solid';
  return v;
}

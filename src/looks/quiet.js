import { colour, mend } from '../../web/looks/colour.js';

export function pairs(projects) {
  const result = new Map(), used = new Set();
  for (const key of projects.map(p => p.key).sort()) {
    let hash = 0;
    for (const c of key) hash = (Math.imul(31,hash) + c.codePointAt(0)) >>> 0;
    let n = hash % 144;
    // A step coprime to 144 visits every combination, even for identical hashes.
    while (used.size < 144 && used.has(n)) n = (n + 5) % 144;
    result.set(key,n);
    used.add(n);
  }
  return result;
}

export function quiet(n) {
  const angle = n % 24 * Math.PI / 12, problems = [], vars = {};
  for (const mode of ['light','dark']) {
    const top = colour(mode === 'light' ? .4 : .30, .078*Math.cos(angle), .078*Math.sin(angle));
    vars[mode] = mend({ top }, mode, false, problems);
  }
  return { from:'name', version:String(n), scheme:'both', pattern:Math.floor(n/24), vars, problems,
    headings:{style:'plain',size:'normal',spacing:0,tilt:0}, movement:'none',
    map:{shape:'cells',label:'none',size:28,gap:'normal',cut:'plain'}, frames:'plain', bands:[], top:{}, words:{}, type:{},
    fonts:{}, drawings:{}, sheet:'', ranges:{}, moves:false };
}

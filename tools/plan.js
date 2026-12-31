#!/usr/bin/env node
/**
 * Reads the cards in cards/ and answers questions about the plan.
 *
 *   node tools/plan.js check      is the plan sound? Exits with an error if not
 *   node tools/plan.js ready      what can start now
 *   node tools/plan.js show ID    one card, and what waits for it
 *   node tools/plan.js json       everything, as data
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), FIELDS = ['id', 'title', 'release', 'size', 'needs', 'owns', 'state'];
const split = s => s.split(',').map(x => x.trim()).filter(Boolean), bad = [], cards = new Map();

for (const f of fs.readdirSync(path.join(ROOT, 'cards')).filter(f => f.endsWith('.md')).sort()) {
  const m = /^---\n(.*?)\n---\n(.*)$/s.exec(fs.readFileSync(path.join(ROOT, 'cards', f), 'utf8'));
  if (!m) { bad.push(`${f}: no header between two --- lines`); continue; }
  const c = Object.fromEntries(m[1].split('\n').map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  const missing = FIELDS.filter(k => !(k in c)); if (missing.length) { bad.push(`${f}: missing ${missing.join(', ')}`); continue; }
  if (cards.has(c.id)) bad.push(`${f}: ${c.id} is used twice`);
  cards.set(c.id, { ...c, needs: split(c.needs), owns: split(c.owns), file: 'cards/' + f, body: m[2].trim() });
}

/** Everything a card waits for, near or far. */
function before(id, seen = new Set()) {
  for (const n of cards.get(id)?.needs || []) if (!seen.has(n)) { seen.add(n); before(n, seen); }
  return seen;
}
const inside = (a, b) => a === b || (a.endsWith('/') && b.startsWith(a)) || (b.endsWith('/') && a.startsWith(b));

function check() {
  for (const c of cards.values()) {
    const say = t => bad.push(`${c.file}: ${t}`);
    if (!c.file.startsWith(`cards/${c.id}-`)) say('the file’s name should begin with its ID');
    if (!['S', 'M', 'L'].includes(c.size)) say(`no size called ${c.size}`);
    if (!['open', 'done'].includes(c.state)) say(`state “${c.state}” is not open or done`);
    if (!c.owns.length) say('owns nothing, so nobody knows what it may change');
    for (const n of c.needs) {
      if (!cards.has(n)) say(`needs ${n}, which does not exist`);
      else if (c.state === 'done' && cards.get(n).state !== 'done') say(`is done, but ${n}, which it needs, is not`);
    }
    if (before(c.id).has(c.id)) say('waits for itself, in a circle');
    for (const h of ['## Build', c.id[0] === 'G' ? '## Passes when' : '## Done when']) if (!c.body.includes(h)) say(`has no “${h.slice(3)}”`);
  }
  const ids = [...cards.keys()];                    // cards that could run together must not own the same files
  ids.forEach((a, i) => ids.slice(i + 1).forEach(b => {
    if (before(a).has(b) || before(b).has(a)) return;
    for (const p of cards.get(a).owns) for (const q of cards.get(b).owns) if (inside(p, q)) bad.push(`${a} and ${b} could run together, and both own ${p.length > q.length ? p : q}`);
  }));
  const pages = ['cards', 'docs', 'docs/guide', 'docs/gates', '.'].flatMap(d => fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.md')).map(f => path.join(d, f)) : []);
  for (const f of pages) for (const [, to] of fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/```.*?```/gs, '').matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^([a-z]+:|#)/.test(to)) continue;
    if (!fs.existsSync(path.resolve(ROOT, path.dirname(f), to.split('#')[0]))) bad.push(`${f}: broken link to ${to}`);
  }
}

const [cmd, arg] = process.argv.slice(2), done = id => cards.get(id)?.state === 'done';
if (cmd === 'check') {
  check(); bad.forEach(b => console.log(b));
  console.log(`${cards.size} cards, ${bad.length ? `${bad.length} problems` : 'no problems'}`); process.exitCode = bad.length ? 1 : 0;
} else if (cmd === 'ready') {
  for (const c of cards.values()) if (c.state === 'open' && c.needs.every(done)) console.log(`${c.id}  ${c.title}`);
} else if (cmd === 'show' && cards.has(arg)) {
  const c = cards.get(arg), after = [...cards.values()].filter(x => x.needs.includes(arg)).map(x => x.id);
  console.log(`${c.body}\n\n${c.file}, release ${c.release}, size ${c.size}, ${c.state}\nOwns: ${c.owns.join(', ')}\nStill waits for: ${c.needs.filter(n => !done(n)).join(', ') || 'nothing'}\nWaiting for it: ${after.join(', ') || 'nothing'}`);
} else if (cmd === 'json') console.log(JSON.stringify([...cards.values()], null, 1));
else { console.log(fs.readFileSync(import.meta.filename, 'utf8').split('/**')[1].split('*/')[0].replace(/^ \* ?/gm, '').trim()); process.exitCode = 1; }

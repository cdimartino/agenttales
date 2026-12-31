import { $, day, esc, many, put, store } from '../page.js';
import { nothing } from '../empty/empty.js';

export const order = 70;
const key = 'at:board-sort';
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
const changed = (a, b) => (b.changed || '').localeCompare(a.changed || '') || byName(a, b);
const sorts = {
  needs: (a, b) => !!b.waiting - !!a.waiting || !!b.problem - !!a.problem || changed(a, b),
  name: byName, changed,
};
let sort = store.get(key), data;
if (!Object.hasOwn(sorts, sort)) sort = 'needs';
const plain = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const need = p => p.waiting ? `<small class="need">${many(p.waiting, 'card')} need${p.waiting === 1 ? 's' : ''} you</small>` : '';

function row(p) {
  // A calendar date has no time zone. Display it on that day in the reader's locale.
  const when = p.changed?.length === 10 ? p.changed + 'T12:00:00' : p.changed;
  const meter = p.total ? `<span class="meter"><i style="width:${100 * p.done / p.total}%"></i><i style="width:${100 * p.doing / p.total}%"></i></span>` : '';
  const paused = p.doing - p.working;
  const counts = p.total == null ? 'Couldn’t read cards' : p.total === 0 ? 'No cards yet' :
    `${p.done} of ${p.total} done${p.working ? ', ' + p.working + ' being worked on' : ''}${paused ? ', ' + paused + ' paused' : ''}`;
  return `<a href="${esc(p.slug)}.html"><div><h3>${esc(p.name)}</h3>
    <small>${esc(p.board)}${when ? ' · Changed ' + day(when) : ''}</small>
    ${p.about ? '<p>' + esc(p.about) + '</p>' : ''}${need(p)}
    ${p.problem ? '<p class="failed">' + esc(p.problem) + '</p>' : ''}</div>
    <div>${meter}<small>${counts}</small></div></a>`;
}

function reason(p) {
  const prefix = data.looked?.command || data.launch || 'agenttales';
  const action = p.command ? ` <code>${esc(prefix)} ${esc(p.command)}</code>` : '';
  const note = p.command && prefix === 'node bin/agenttales.js' ? ' (from the AgentTales folder)' : '';
  return `<h3>${esc(p.name)}</h3><small>${esc([p.board, p.where].filter(Boolean).join(' · '))}</small>
    <p>${esc(p.reason)} ${esc(p.fix)}${action}${note}</p>`;
}

const shell = `<h2>All boards</h2>
  <div id="board-tools"><label>Find a board<input type="search" autocomplete="off" placeholder="Name, tool or description"></label>
  <div role="group" aria-label="Sort boards"><button data-sort="needs">What needs you</button><button data-sort="name">Name</button><button data-sort="changed">Last changed</button></div>
  <small role="status" id="showing"></small></div>
  <ul class="projects"></ul>
  <div id="omitted"><h2>Not shown</h2><ul class="rows"></ul></div>
  <p id="no-match">No boards match. <button class="reset">Show all</button></p>
  <div id="directions"></div>`;

// Keep links (including any previews inside them) alive across polls and reordering.
function update(list, items, render, query) {
  const old = new Map([...list.children].map(li => [li.dataset.slug, li]));
  let count = 0;
  items.forEach((p, i) => {
    const li = old.get(p.slug) || document.createElement('li');
    old.delete(p.slug);
    li.dataset.slug = p.slug;
    const html = render(p);
    if (li.content !== html) { li.innerHTML = html; li.content = html; }
    li.hidden = !plain([p.name, p.board, p.about].join(' ')).includes(query);
    if (!li.hidden) count++;
    if (list.children[i] !== li) list.insertBefore(li, list.children[i] || null);
  });
  for (const li of old.values()) li.remove();
  list.hidden = !count;
  return count;
}

function display() {
  const root = $('projects'), input = root.querySelector('input'), focus = document.activeElement;
  const focusedRow = focus?.closest('.projects li');
  const { projects, left = [], problems = [] } = data;
  const total = projects.length + left.length;
  $('board-tools').hidden = total < 2 && !input.value;
  for (const button of root.querySelectorAll('[data-sort]')) button.setAttribute('aria-pressed', sort === button.dataset.sort);
  const query = plain(input.value.trim());
  const active = update(root.querySelector('.projects'), [...projects].sort(sorts[sort]), row, query);
  const issues = problems.map((p, i) => ({ name: p.board, slug: 'issue:' + i, reason: p.problem, fix: 'Run doctor for details.' }));
  const rest = update(root.querySelector('.rows'), [...left].sort(byName).concat(issues), reason, query);
  $('omitted').hidden = !rest;
  const visible = active + [...root.querySelectorAll('#omitted li:not([hidden])')].filter(x => !x.dataset.slug.startsWith('issue:')).length;
  $('showing').textContent = 'Showing ' + visible + ' of ' + total;
  $('no-match').hidden = !query || !!(active + rest);
  const target = focus?.isConnected ? focus : focusedRow?.querySelector('a');
  if (target?.isConnected && document.activeElement !== target) target.focus({ preventScroll: true });
}

export function home(d) {
  data = d;
  if (!$('board-tools')) {
    put('projects', shell);
    const root = $('projects'), input = root.querySelector('input');
    input.addEventListener('input', display);
    root.querySelector('.reset').onclick = () => { input.value = ''; display(); input.focus(); };
    for (const button of root.querySelectorAll('[data-sort]')) button.onclick = () => {
      sort = button.dataset.sort;
      store.set(key, sort);
      display();
    };
  }
  display();
  const html = d.projects.length ? '' : nothing(d.looked, d.left?.length);
  if ($('directions').content !== html) { $('directions').innerHTML = html; $('directions').content = html; }
}

export function project({ others = [] }) {
  put('others', others.length ? '<h2>Other boards</h2><ul class="links">' +
    others.map(p => `<li><a href="${esc(p.slug)}.html">${esc(p.name)}</a> ${need(p)}</li>`).join('') + '</ul>' : '');
}

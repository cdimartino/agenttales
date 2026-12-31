import { $, day, esc, put } from '../page.js';
import { openCard } from '../shipped/shipped.js';

export const order = 20;

export function project({ cards: C }) {
  const w = C.filter(c => c.waiting);
  const G = new Map(); for (const c of C) { if (!G.has(c.group)) G.set(c.group, []); G.get(c.group).push(c); }
  const order = { done: 0, doing: 1, todo: 2, planned: 3 }, name = c => `${c.id ? `${c.id}. ` : ''}${c.title}: ${c.waiting ? 'waiting for you' : c.state === 'done' ? `finished ${day(c.finishedAt)}` : c.state === 'doing' ? `${c.step}${c.working ? '' : ', stopped'}` : c.state === 'todo' ? 'to come' : 'planned, no card yet'}`;
  put('map', C.length ? `<h2>The whole board</h2><div class="key"><span><i class="c done"></i>Finished</span><span><i class="c doing"></i>In progress</span>${w.length ? '<span><i class="c waiting"></i>Waiting for you</span>' : ''}<span><i class="c todo"></i>To come</span><span><i class="c planned"></i>Planned</span></div><p id="pick" aria-live="polite">Point at a card to see what it is. Pick a finished one to see what came of it.</p>${[...G].map(([g, L]) => `<div class="group"><div><h3>${esc(g || (G.size > 1 ? 'On their own' : 'All cards'))}</h3><small>${L.filter(c => c.state === 'done').length} of ${L.length} finished</small></div><div class="cells">${L.sort((a, b) => order[a.state] - order[b.state] || (a.finishedAt || '').localeCompare(b.finishedAt || '')).map(c => `<button type="button" class="c ${c.waiting ? 'waiting' : c.state}" data-id="${esc(c.id)}" data-state="${c.state}" aria-label="${esc(name(c))}"><span class="n">${esc(c.id || "·")}</span><span class="t">${esc(c.title)}</span></button>`).join('')}</div></div>`).join('')}` : '<h2>No cards yet</h2>');
}

document.addEventListener('click', e => {
  const t = e.target.closest('button.c');
  if (!t) return;
  if (t.dataset.state === 'done') openCard(t.dataset.id);
  else if (t.classList.contains('waiting')) $(`ask-${t.dataset.id}`)?.scrollIntoView({ block: 'start' });
});
for (const k of ['pointerover', 'focusin']) document.addEventListener(k, e => { const b = e.target.closest?.('button.c'); if (b) $('pick').textContent = b.getAttribute('aria-label'); });

import { day, esc, many, page, put } from '../page.js';
import { show, setItems } from './box.js';

export const order = 40;

let previous = [], limit = 12, only = 'all';
const kinds = x => { const n = k => x.media.filter(m => m.kind === k).length; return [[n('image'), 'picture'], [n('video'), 'film'], [n('audio'), 'sound']].filter(a => a[0]).map(a => many(...a)).join(', ') || 'In words'; };

export function project() {
  const S = page.data.shipped, see = S.filter(x => x.media.length);
  const shown = only === 'all' ? S : S.filter(x => !!x.media.length === (only === 'see'));
  const active = document.activeElement, focused = previous[active?.dataset?.shipped]?.id;
  previous = shown;
  setItems(shown);
  const tile = x => { const m = x.media.find(m => m.kind !== 'audio'); return m ? m.kind === 'video' ? `<video src="${m.src}#t=1" muted preload="metadata"></video>` : `<img src="${m.small || m.src}" alt="" loading="lazy">` : `<span>${esc(x.text || 'Nothing was written about this one.')}</span>`; };
  put('shipped-list', S.length ? `<h2>What was shipped</h2><p id="looking" class="soft" hidden></p>${see.length && see.length < S.length ? `<div class="pickers" role="group" aria-label="Show">${[['all', `All ${S.length}`], ['see', `With something to see, ${see.length}`], ['words', `In words, ${S.length - see.length}`]].map(([k, t]) => `<button type="button" data-only="${k}" aria-pressed="${k === only}">${t}</button>`).join('')}</div>` : ''}<ul class="shipped">${shown.slice(0, limit).map((x, i) => `<li><button type="button" data-shipped="${i}"><span class="pic">${tile(x)}</span><b>${esc(x.title)}</b><small>${esc([kinds(x), day(x.at)].filter(Boolean).join(', '))}</small></button></li>`).join('')}</ul>${shown.length > limit ? `<button type="button" class="more">Show ${shown.length - limit} more</button>` : ''}` : '');
  // A count changing on its own must not replace the tiles.
  const note = document.getElementById('looking'), progress = page.data.looking;
  if (note) {
    note.hidden = !progress;
    const text = progress ? `Still looking for pictures: ${progress.looked} of ${progress.of} finished cards checked.` : '';
    if (note.textContent !== text) note.textContent = text;
  }
  if (focused != null && !active.isConnected) {
    const i = shown.findIndex(x => x.id === focused);
    document.querySelector(`[data-shipped="${i}"]`)?.focus({ preventScroll: true });
  }
  return shown;
}

export function openCard(id) {
  only = 'all';
  show(project().findIndex(x => x.id === id));
}

document.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.only) {
    only = t.dataset.only;
    limit = 12;
    project();
    document.querySelector(`[data-only=${only}]`)?.focus();
  } else if (t.classList.contains('more')) {
    limit = 1e4;
    project();
  }
});

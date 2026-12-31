import { $, day, esc, links } from '../page.js';

let shown = [], index = 0;
export function setItems(items) { shown = items; }

export function show(i) {
  const x = shown[i]; if (!x) return; index = i;
  $('body').innerHTML = `<small>${esc([x.group, x.at ? `Finished ${day(x.at)}` : ''].filter(Boolean).join('. '))}</small><h2 id="box-title">${esc(x.title)}</h2>${(x.text || 'Nothing was written about this one.').split('\n').map(p => `<p class="words">${esc(p)}</p>`).join('')}${links(x.links)}${x.auto ? '<p class="soft" style="margin-top:12px">These were picked automatically from the card’s own files.</p>' : ''}<div class="media">${x.media.map(m => `<figure class="${m.h > m.w * 1.25 ? 'tall' : ''}">${m.kind === 'video' ? `<video src="${m.src}" controls muted loop playsinline preload="metadata"></video>` : m.kind === 'audio' ? `<audio src="${m.src}" controls preload="none"></audio>` : `<a href="${m.full || m.src}" target="_blank"><img src="${m.src}" alt="${esc(m.title)}"${m.w ? ` width="${m.w}" height="${m.h}"` : ''}></a>`}${m.title ? `<figcaption>${esc(m.title)}</figcaption>` : ''}</figure>`).join('')}</div>`;
  $('at').textContent = `${i + 1} of ${shown.length}`; document.querySelector('[data-go="-1"]').disabled = !i; document.querySelector('[data-go="1"]').disabled = i >= shown.length - 1; $('body').scrollTop = 0; if (!$('box').open) $('box').showModal();
}

document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (e.target === $('box') || t?.id === 'close') return $('box').close(); if (!t) return;
  if (t.dataset.go) show(index + +t.dataset.go); else if (t.dataset.shipped) show(+t.dataset.shipped);
});
$('box').addEventListener('keydown', e => { if (/VIDEO|AUDIO/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') show(index - 1); if (e.key === 'ArrowRight') show(index + 1); });
$('box').addEventListener('close', () => { $('body').innerHTML = ''; });

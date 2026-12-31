import { esc, put } from '../page.js';

export const order = 50;

export function project(d) {
  const next = d.cards.filter(c => c.state === 'todo' && !c.waiting && !c.working);
  put('next', next.length ? `<h2>To come</h2><ul class="rows two">${next.slice(0, 14).map(c => `<li><h3>${esc(c.title)}</h3></li>`).join('')}</ul>${next.length > 14 ? `<p class="soft">And ${next.length - 14} more.</p>` : ''}` : '');
}

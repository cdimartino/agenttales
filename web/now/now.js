import { day, esc, links, put } from '../page.js';

export const order = 30;

export function project(d) {
  const doing = d.cards.filter(c => c.state === 'doing' && !c.waiting);
  put('now', doing.length ? `<h2>In progress</h2><ul class="rows">${doing.sort((a, b) => b.working - a.working).map(c => { const i = d.steps.indexOf(c.step); return `<li class="row"><div><h3>${esc(c.title)}</h3><small>${c.working ? 'An agent is working on it now.' : 'No agent is working on it.'}${c.startedAt ? ` In this step since ${day(c.startedAt)}.` : ''}</small>${links(c.links)}</div><div>${i >= 0 ? `<div class="steps">${d.steps.map((_, j) => `<i class="${j <= i ? 'p' : ''}"></i>`).join('')}</div>` : ''}<small>${esc(c.step)}${i >= 0 ? `, step ${i + 1} of ${d.steps.length}` : ''}</small></div></li>`; }).join('')}</ul>` : '');
}

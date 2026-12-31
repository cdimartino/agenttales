import { day, esc, links, put, web } from '../page.js';
import { askForm, canSay } from './form.js';

export const order = 10;

export function home({ asks }) {
  put('you', asks.length ? `<h2>Waiting for you</h2><ul class="rows">${asks.map(a => `<li><h3><a href="/p/${a.p.slug}#ask-${encodeURIComponent(a.id)}">${esc(a.title)}</a></h3><p>${esc(a.text)}</p><small>${esc(a.p.name)}${a.since ? `, since ${day(a.since)}` : ''}</small></li>`).join('')}</ul>` : '');
}

function article(c, readOnly) {
  const { text, since, links: extra, detail, act } = c.waiting;
  const refs = [...(extra || []), ...(c.links || [])];
  const directions = act ? `<div class="act"><h4>What to do</h4><p>${esc(act)}</p>
    ${refs.filter(x => web(x.url)).map(x => `<a class="button" href="${esc(x.url)}" target="_blank" rel="noreferrer">${esc(x.label)}</a>`).join(' ')}</div>` : links(refs);
  return `<article class="ask" id="ask-${esc(c.id)}"><h3>${esc(c.title)}</h3><p>${esc(text)}</p>
    <small>Card ${esc(c.id)}${since ? `, since ${day(since)}` : ''}</small>${directions}
    ${detail && detail !== text ? `<details><summary>What the agent wrote</summary><div class="detail">${esc(detail)}</div></details>` : ''}
    ${askForm(c, 'Your answer', readOnly)}</article>`;
}

export function project(d, typing) {
  if (typing) return;
  const waiting = d.cards.filter(c => c.waiting);
  const readOnly = canSay() ? '' : d.answers.readOnly ? 'AgentTales is read only.' : 'AgentTales can’t send answers to this kind of board yet.';
  // The form shows the receipt only for the question it is asking now.
  const recent = d.answers.sent.filter(a => a.card && Date.now() - Date.parse(a.at) < 86400000 &&
    (!a.question || d.answers.questions[a.card] !== a.question)).slice(0, 5);
  const asks = waiting.length ? '<h2>Waiting for you</h2>' + waiting.map(c => article(c, readOnly)).join('') : '';
  const sent = recent.length ? `<h2>What you sent</h2><ul class="rows">${recent.map(a =>
    `<li><h3>${esc(a.title)}</h3><p>“${esc(a.text.slice(0, 200))}”</p><small>${esc(a.say)}</small></li>`).join('')}</ul>` : '';
  put('you', asks + sent);
}

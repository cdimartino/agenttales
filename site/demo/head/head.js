import { $, fig, many } from '../page.js';

export const order = 0;

export function home(d) {
  const { projects: P, asks } = d;
  const sum = k => P.reduce((n, p) => n + (p[k] || 0), 0);
  $('title').textContent = asks.length ? `${many(asks.length, 'thing')} need${asks.length === 1 ? 's' : ''} you` : sum('working') ? `${many(sum('working'), 'agent')} working, nothing waiting on you` : 'Nothing is waiting on you';
  if (!P.length) $('title').textContent = d.left?.length ? 'No boards are showing' : 'Find your boards';
  if (!asks.length && (P.some(p => p.problem) || d.problems?.length)) $('title').textContent = 'Some boards couldn’t be read';
  $('score').innerHTML = P.some(p => p.total != null) ? fig(asks.length, asks.length === 1 ? 'needs you' : 'need you', asks.length ? 'you' : '') + fig(sum('working'), 'being worked on') + fig(sum('done'), 'finished') : '';
  $('crumb').textContent = 'AgentTales';
}

export function project(d) {
  const w = d.cards.filter(c => c.waiting), doing = d.cards.filter(c => c.state === 'doing' && !c.waiting);
  const coming = d.cards.filter(c => !c.waiting && !c.working && (c.state === 'todo' || c.state === 'planned')).length;
  document.title = `${d.name} · AgentTales`; $('crumb').innerHTML = '<a href="./">All boards</a>'; $('title').textContent = d.name; $('about').textContent = d.about || '';
  if (d.total == null) { $('score').innerHTML = ''; return; }
  $('score').innerHTML = fig(d.done, 'finished') + (d.working ? fig(d.working, 'being worked on') : '') + (doing.some(c => !c.working) ? fig(doing.filter(c => !c.working).length, 'stopped') : '') + fig(coming, 'to come') + (w.length ? fig(w.length, w.length === 1 ? 'needs you' : 'need you', 'you') : '');
}

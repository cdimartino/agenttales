const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const web = u => /^https?:\/\//.test(u || ''), slug = /^\/p\/([\w-]+)$/.exec(location.pathname)?.[1];
const day = t => { if (!t) return ''; const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? 'today' : d.toLocaleDateString([], { day: 'numeric', month: 'long', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) }); };
const links = l => l?.length ? `<p class="links">${l.filter(x => web(x.url)).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noreferrer">${esc(x.label)}</a>`).join('')}</p>` : '';
const fig = (n, w, c = '') => `<div class="fig ${c}"><div class="slats" aria-hidden="true">${[...String(n)].map(x => `<i>${x}</i>`).join('')}</div><span><span hidden>${n} </span>${w}</span></div>`;
export const page = { data: null, busy: false };
let was = {};
export function forget() { was = {}; }
const put = (id, html) => { let e = $(id); if (!e) { e = document.createElement('section'); e.id = id; $('main').append(e); } e.hidden = !html; if (was[id] !== html) { was[id] = html; e.innerHTML = html || ''; } };
const store = { get: k => { try { return JSON.parse(localStorage[k] || 'null'); } catch { return null; } }, set: (k, v) => { try { v ? localStorage[k] = JSON.stringify(v) : delete localStorage[k]; } catch { /* a private window */ } } };
export { $, esc, many, web, slug, day, links, fig, put, store };

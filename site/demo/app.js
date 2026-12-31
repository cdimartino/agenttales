/* A part is web/<name>/<name>.js, with optional <name>.css and server-only data.js.
 * Export order and home(data) and/or project(data, typing). Call put even for
 * empty sections so the first render fixes their place on later updates. */
import { parts } from './parts.js';
import { $, page, slug } from './page.js';
import { draftSaved, typing } from './ask/form.js';

parts.sort(([a, x], [b, y]) => (x.order ?? 0) - (y.order ?? 0) || a.localeCompare(b));

const version = document.querySelector('meta[name="agenttales-version"]')?.content;
const placeKey = 'at:place', lastUpdate = 'at:last-update';
let composing = false, lastInput = 0;
for (const event of ['keydown', 'input', 'compositionend']) {
  document.addEventListener(event, () => { lastInput = Date.now(); });
}
document.addEventListener('compositionstart', () => { composing = true; });
document.addEventListener('compositionend', () => { composing = false; });

function place() {
  const box = document.activeElement;
  const anchor = [...document.querySelectorAll('main [id]')].find(e => {
    const r = e.getBoundingClientRect();
    return r.height && r.bottom > 0 && r.top < innerHeight;
  });
  return {
    path: location.pathname, at: Date.now(), y: scrollY, anchor: anchor?.id, top: anchor?.getBoundingClientRect().top,
    focus: box.matches('textarea') ? { id: box.id, start: box.selectionStart, end: box.selectionEnd,
      direction: box.selectionDirection, height: box.style.height, scroll: box.scrollTop } : null,
    details: [...document.querySelectorAll('main details[open]')].map(e => e.closest('[id]').id),
    only: document.querySelector('[data-only][aria-pressed=true]')?.dataset.only,
    more: document.querySelectorAll('[data-shipped]').length > 12,
  };
}

function restore() {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(placeKey));
    sessionStorage.removeItem(placeKey);
  } catch { return false; }
  if (!saved || saved.path !== location.pathname || Date.now() - saved.at > 60000) return false;
  // Replay the gallery's own controls so its filter and pagination stay in sync.
  if (saved.only) [...document.querySelectorAll('[data-only]')].find(b => b.dataset.only === saved.only)?.click();
  if (saved.more) document.querySelector('#shipped-list .more')?.click();
  for (const id of saved.details) $(id)?.querySelector('details')?.setAttribute('open', '');
  const f = saved.focus, box = f && $(f.id);
  if (box?.matches('textarea')) {
    box.style.height = f.height;
    box.focus({ preventScroll: true });
    box.setSelectionRange(f.start, f.end, f.direction);
    box.scrollTop = f.scroll;
  }
  const anchor = saved.anchor && $(saved.anchor);
  scrollTo(0, anchor ? scrollY + anchor.getBoundingClientRect().top - saved.top : saved.y);
  return true;
}

function update(next) {
  if (!version || !next || next === version) return '';
  if (page.busy || composing || Date.now() - lastInput < 3000 || document.querySelector('dialog[open]') ||
    [...document.querySelectorAll('audio,video')].some(m => !m.paused && !m.ended)) return '';
  const manual = 'AgentTales was updated. Reload this page when you’re ready.';
  if (![...document.querySelectorAll('form[data-card] textarea')].every(draftSaved)) return manual;
  try {
    if (sessionStorage.getItem(lastUpdate) === next) return manual;
    sessionStorage.setItem(placeKey, JSON.stringify(place()));
    sessionStorage.setItem(lastUpdate, next);
  } catch { return manual; }
  location.reload();
  return '';
}

function draw(d) {
  if (!slug) {
    d.projects.sort((a, b) => (b.waiting > 0) - (a.waiting > 0) || (b.last || '').localeCompare(a.last || ''));
    d.asks = d.projects.flatMap(p => p.asks.map(a => ({ ...a, p })));
  }
  const editing = typing();
  let lost = false;
  for (const [name, part] of parts) {
    try {
      if (slug) part.project?.(d, editing);
      else part.home?.(d);
    } catch (e) {
      console.error(name, e);
      lost = true;
    }
  }
  return lost;
}

export async function tick() {
  let bad = '', lost = false;
  const first = !page.data;
  try {
    const r = await fetch(slug ? `/api/projects/${slug}` : '/api/projects', { signal: AbortSignal.timeout(8000) }); if (r.status === 404) { $('live').innerHTML = 'This project isn’t shown any more. <a href="./">All boards</a>'; return; }
    if (!r.ok) throw new TypeError('bad answer');
    page.data = await r.json();
  } catch (e) { lost = true; if (!['TypeError', 'TimeoutError', 'AbortError'].includes(e.name)) console.error(e); }
  const d = page.data;
  if (!lost) {
    const notice = !first && update(d.version);
    lost = draw(d);
    if (first && !restore() && location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
    bad = notice || (slug ? d.problem : d.problems.map(p => `${p.board}: ${p.problem}`).join('. '));
    if (!bad && !slug && d.projects.some(p => p.problem)) bad = 'Some boards couldn’t be read. Figures may be incomplete or out of date.';
  }
  $('live').className = lost || bad ? 'bad' : ''; $('live').textContent = lost ? 'Updating has stopped. AgentTales isn’t running.' : bad || (slug ? `Up to date, from ${d.board}` : 'Up to date');
}

tick();
setInterval(() => document.hidden || tick(), 4000);
document.addEventListener('visibilitychange', () => document.hidden || tick());

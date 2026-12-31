import { made, story, values } from './projects.js';

const key = 'at-demo';
let memory, storage = true;

function load() {
  try { if (storage) memory = JSON.parse(sessionStorage.getItem(key)); } catch { storage = false; }
  return memory ??= { start: Date.now(), step: 0, since: Date.now(), sent: [] };
}

function save(state) {
  memory = state;
  try { if (storage) sessionStorage.setItem(key, JSON.stringify(state)); } catch { storage = false; }
}

function moment(state) {
  // The app polls every four seconds while visible. Never skip a scene.
  const now = Date.now();
  if (state.step < story.length - 1 && now - state.since >= 6000) {
    state.step++;
    state.since = now;
  }
  save(state);
  // Leave time to read the receipt. A message on Stockwell isn't a sign-off.
  const answered = new Set(state.sent.filter(a =>
    a.project === 'ridgeline' && a.card && now - Date.parse(a.at) >= 8000).map(a => a.card));
  return story[state.step][[...answered].sort().join()];
}

function today(data, start) {
  return JSON.parse(JSON.stringify(data), (_, value) =>
    typeof value === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value)
      ? new Date(start + (Date.parse(value) - made)).toISOString() : value);
}

// HTTP servers on a local network may lack randomUUID. Only a unique press
// identifier is needed for the pretend board.
if (!crypto.randomUUID) crypto.randomUUID = () => crypto.getRandomValues(new Uint32Array(4)).join('-');

function answer(state, q) {
  const old = state.sent.find(a => a.once === q.once);
  if (old) return Response.json(old);
  const page = story[state.step][''].pages[q.project];
  const card = values[page.cards].find(c => c.id === q.card);
  if (q.card && !card?.waiting) return Response.json({ error: 'That card is no longer waiting.' }, { status: 409 });
  const destination = card ? 'card’s agent' : 'board’s backlog';
  const receipt = {
    ref: 'demo-' + state.sent.length, once: q.once, project: q.project, card: card?.id ?? null,
    title: card?.title || 'Feedback', text: q.text, question: card ? q.question : null,
    at: new Date().toISOString(), state: 'sent',
    say: `Nothing was sent, because this is a demo. In AgentTales your words would go to the ${destination}.`,
  };
  state.sent.push(receipt);
  save(state);
  return Response.json(receipt);
}

window.fetch = async (url, options = {}) => {
  const state = load();
  if (options.method === 'POST' && url === '/api/answer') return answer(state, JSON.parse(options.body));
  const slug = /^\/api\/projects\/([\w-]+)$/.exec(url)?.[1];
  if ((options.method || 'GET') !== 'GET' || (url !== '/api/projects' && !Object.hasOwn(story[0][''].pages, slug)))
    throw new TypeError('Only demo projects are available.');
  const { pages, list } = moment(state);
  if (!slug) return Response.json(today({ ...list, projects: list.projects.map(i => values[i]) }, state.start));
  const data = Object.fromEntries(Object.entries(pages[slug]).map(([k, i]) => [k, values[i]]));
  const page = today(data, state.start);
  page.answers.sent = state.sent.filter(a => a.project === slug).slice(-20).reverse()
    .map(({ project, once, ...receipt }) => receipt);
  return Response.json(page);
};

// Keep even “Open link in new tab” inside the demo.
const note = document.querySelector('#demo-note');
const original = [...note.childNodes];
let restore;
document.addEventListener('click', event => {
  if (!event.target.closest('a[data-example]')) return;
  event.preventDefault();
  note.textContent = 'That link is made up, so it goes nowhere.';
  clearTimeout(restore);
  restore = setTimeout(() => note.replaceChildren(...original), 4000);
});

document.querySelector('#restart').onclick = () => {
  const slugs = Object.keys(story[0][''].pages);
  for (const name of ['sessionStorage', 'localStorage']) {
    try {
      const store = window[name];
      for (const k of Object.keys(store)) {
        if (slugs.some(slug => k.startsWith('at:' + slug + ':'))) store.removeItem(k);
      }
      if (name === 'sessionStorage') store.removeItem(key);
    } catch { /* Storage is optional. */ }
  }
  location.reload();
};

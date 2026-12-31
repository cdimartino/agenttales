import { $, esc, put, store } from '../page.js';

export const order = 45;
const key = 'at:skip-skill';
let dismissed = false;

const places = list => list.map(p => `<p class="soft">${esc(p.where)} (${p.there ? 'found' : 'not found'})</p>`).join('');

export function nothing({ tools = [], folders = [], command = 'agenttales' } = {}, hasBoards = false) {
  const add = command + ' add';
  return `<div class="empty"><h2>${hasBoards ? 'Looking for another board?' : 'No boards were found yet'}</h2>
    <p>${folders.length ? 'AgentTales checked these folders.' : 'You haven’t added any folders yet.'} Keep this page open. It notices added folders within a few seconds.</p>
    ${places(folders)}
    ${tools.map(b => `<div class="start"><h3>${esc(b.name)}</h3><div>
      <p>${esc(b.start).replace(esc(add), () => '<code>' + esc(add) + '</code>')}</p>${places(b.places)}
    </div></div>`).join('')}
    <p>To explore three made-up projects, run <code>${esc(command)} demo</code></p></div>`;
}

export function project(d) {
  if (!d.nudge || dismissed || store.get(key)) return put('nudge', '');
  put('nudge', `<div><h2>Show what shipped</h2>
    <p>Some finished cards have no saved words or pictures. Teach your agent to add them with the show-what-shipped skill.</p>
    <p>Copy the folder <code>${esc(d.skill)}</code> into <code>~/.claude/skills/</code> for Claude Code or <code>~/.agents/skills/</code> for Codex.</p>
    <button>Not now</button></div>`);
  $('nudge').querySelector('button').onclick = () => {
    dismissed = true;
    store.set(key, true);
    put('nudge', '');
    const next = document.querySelector('#nudge ~ section:not([hidden]) h2') || $('title');
    next.tabIndex = -1;
    next.focus({ preventScroll: true });
  };
}

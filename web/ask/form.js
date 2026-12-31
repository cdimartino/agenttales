import { esc, page, slug, store } from '../page.js';
import { tick } from '../app.js';

export const typing = () => document.activeElement?.tagName === 'TEXTAREA' || page.busy ||
  [...document.querySelectorAll('form[data-card] textarea')].some(box => !draftSaved(box));
export const canSay = () => page.data.canAnswer && !page.data.answers.readOnly;
const draftKey = card => `at:${slug}:${card || 'feedback'}`;
const otherWords = (draft, text) => draft && draft.trim() !== text ? ' The words in the box were not sent.' : '';

// A new tab can pick up a shared draft. Once edited, this tab keeps its own copy
// across redraws and reloads, even if another tab edits or sends the same draft.
function draftFor(key) {
  try {
    const own = sessionStorage.getItem(key);
    if (own !== null) return own;
  } catch { /* Fall back to the shared draft. */ }
  return store.get(key) || '';
}

function saveDraft(key, words, sent) {
  try { sessionStorage.setItem(key, words); } catch { /* The reload guard checks storage. */ }
  if (sent === undefined || store.get(key) === sent) store.set(key, words);
}

export const draftSaved = box => !box.value || box.value === box.defaultValue ||
  draftFor(draftKey(box.form.dataset.card)) === box.value;

function choices(items, enabled) {
  if (!items?.length) return '';
  const label = x => esc(x.text) + (x.recommended ? '<small>The agent recommends this</small>' : '');
  if (!enabled) return `<ul class="choices">${items.map(x => `<li>${label(x)}</li>`).join('')}</ul>`;
  return `<div class="choices" role="group" aria-label="Send one of these answers">${items.map(x =>
    `<button type="submit" name="choice" value="${esc(x.text)}">${label(x)}</button>`).join('')}</div>`;
}

export function askForm(c, say, readOnly = '') {
  const id = c?.id || 'feedback', draft = draftFor(draftKey(id));
  const { questions, sent } = page.data.answers, question = questions?.[id] || '';
  const past = sent.find(a => a.card === (c?.id ?? null) && (!question || a.question === question));
  const answered = past && past.state !== 'failed';
  const items = !answered && !c?.waiting.act && c?.waiting.choices;
  const receipt = past ? `<p class="receipt" role="status">${answered && c ? 'You answered' : 'Your words'} “${esc(past.text.slice(0, 200))}”
    <br><span class="${answered ? '' : 'failed'}">${esc(past.say)}</span>
    ${answered ? otherWords(draft, past.text) : ''}</p>` : '';
  if (readOnly) return receipt + choices(items, false) + `<p class="soft">${esc(readOnly)}</p>`;
  return `<form data-card="${esc(c?.id)}" data-question="${esc(question)}">
    ${receipt}${choices(items, true)}
    <label for="t-${esc(id)}">${items?.length ? 'Or say it in your own words' : say}</label>
    <textarea id="t-${esc(id)}" rows="3" maxlength="12000">\n${esc(draft)}</textarea>
    <div class="send"><button type="submit" class="${c ? 'primary' : ''}">${c ? 'Send answer' : 'Send feedback'}</button>
      <small>${esc(c ? page.data.goes.card : page.data.goes.feedback)}</small></div>
    <p class="said" role="status"></p></form>`;
}

async function send(body) {
  let key = page.data.answers.key;
  for (let attempt = 0; ; attempt++) {
    const r = await fetch('/api/answer', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AgentTales-Key': key }, body });
    const reply = await r.json();
    if (r.status >= 500) throw new Error('No receipt');
    if (attempt || r.status !== 403 || !reply.again) return reply;
    const data = await (await fetch(`/api/projects/${slug}`)).json();
    key = page.data.answers.key = data.answers.key;
  }
}

document.addEventListener('input', e => {
  if (e.target.matches('form[data-card] textarea')) saveDraft(draftKey(e.target.form.dataset.card), e.target.value);
});

document.addEventListener('submit', async e => {
  const f = e.target;
  if (!f.matches('form[data-card]')) return;
  e.preventDefault();
  if (page.busy) return;
  const { card, question } = f.dataset, box = f.querySelector('textarea'), say = f.querySelector('.said');
  const choice = e.submitter?.name === 'choice', text = choice ? e.submitter.value : box.value.trim();
  if (!text) { say.innerHTML = '<span class="failed">Write something first.</span>'; return; }
  const key = draftKey(card), pending = key + ':pending', last = store.get(pending) || f.pending;
  const once = last?.text === text && last.question === question ? last.once : crypto.randomUUID();
  f.pending = { once, text, question };
  store.set(pending, f.pending);
  if (document.activeElement === box) box.blur();
  page.busy = true;
  for (const button of f.querySelectorAll('button')) button.disabled = true;
  say.textContent = 'Sending…';
  let reply;
  try {
    reply = await send(JSON.stringify({ project: slug, card: card || undefined, text, choice, question, once }));
  } catch {
    say.textContent = 'AgentTales stopped before it could say whether this arrived. Press again: it won’t be sent twice.';
    return;
  } finally {
    page.busy = false;
    for (const button of f.querySelectorAll('button')) button.disabled = false;
  }
  delete f.pending;
  if (store.get(pending)?.once === once) store.set(pending, null);
  if (reply.error) { say.innerHTML = `<span class="failed">${esc(reply.error)}</span>`; return; }
  if (!choice && (reply.state === 'sent' || reply.state === 'held') && box.value.trim() === text) {
    saveDraft(key, '', box.value);
    box.value = '';
  }
  say.textContent = reply.say + (choice ? otherWords(box.value, text) : '');
  await tick();
});

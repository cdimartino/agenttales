/**
 * Sends a person's answer to a card's agent. This is the only thing AgentTales ever sends, and only when a button is pressed.
 * The page names a card and gives some words. Which board and project that means is decided here, never by the page.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { home, readJson, writeJson } from './config.js';

const LIMIT = 12000, BODY = 60000;
const file = () => path.join(home(), 'answers.json');

function question(card) {
  if (!card?.waiting) return null;
  const { since, text, choices } = card.waiting;
  return crypto.createHash('sha256').update(JSON.stringify([card.id, since, text, choices, ...(card.question ? [card.question] : [])])).digest('hex').slice(0, 24);
}

export function delivery(status) {
  if (status && typeof status === 'object') return status;
  switch (status) {
    case 'delivered': return { state: 'sent', queued: false, say: 'Your answer reached the agent.' };
    case 'queued': return { state: 'sent', queued: true, say: 'The agent is busy. It will read your answer when its turn ends.' };
    case 'held': return { state: 'held', queued: false, say: 'Your answer is being kept for the next agent.' };
    case 'lost': return { state: 'failed', queued: false, say: 'It never reached the agent. Send it again if it still matters.' };
  }
}

export class Answers {
  checked = new WeakMap();
  key = crypto.randomBytes(24).toString('base64url');
  constructor(watch, port, readOnly) {
    this.watch = watch; this.port = port; this.readOnly = readOnly; this.sent = readJson(file(), []);
    for (const a of this.sent) if (a.state === 'sending') Object.assign(a, { state: 'unsure', say: 'AgentTales stopped while sending this. Look at the card before you send it again.' });
  }
  keep() { writeJson(file(), this.sent.slice(-300)); }
  recheck(project, records) {
    const s = this.watch.state.get(project), now = Date.now();
    if (!s?.board || !s.project.board.arrived) return;
    const pending = records.filter(a => now - Date.parse(a.at) < 86400000 &&
      (a.state === 'held' || a.state === 'unsure' || a.queued));
    let changed = false;
    for (const a of pending.slice(-5)) {
      if (now - this.checked.get(a) < 5000) continue;
      this.checked.set(a, now);
      const card = a.card && s.board.cards.find(c => c.id === a.card);
      if (a.card && !card) continue;
      try {
        const status = s.project.board.arrived(s.project, card, a.ref);
        const result = delivery(status);
        if (!result || (result.state === a.state && !!result.queued === !!a.queued)) continue;
        if (!card && typeof status === 'string' && result.state === 'sent') result.say = 'Your feedback is in the backlog.';
        Object.assign(a, result);
        changed = true;
      } catch { /* Try again when the board is readable. */ }
    }
    if (changed) try { this.keep(); } catch { /* Keep showing the board even if the disk is full. */ }
  }
  page(project) {
    const cards = this.watch.state.get(project)?.board?.cards || [];
    const questions = Object.fromEntries(cards.filter(c => c.waiting).map(c => [c.id, question(c)]));
    const records = this.sent.filter(a => a.project === project);
    this.recheck(project, records);
    const sent = records.slice(-20).reverse().map(({ ref, card, title, text, state, say, at, question }) =>
      ({ ref, card, title, text, state, say, at, question }));
    return { key: this.key, readOnly: this.readOnly, questions, sent };
  }

  /** Another website open in the same browser must not be able to submit. It can't pass the origin check or read the key. */
  refuse(h) {
    const only = 'Answers are only taken from AgentTales itself';
    if (this.readOnly) return { error: 'AgentTales is set to read only' };
    if (h.origin !== 'http://' + h.host || (h['sec-fetch-site'] || 'same-origin') !== 'same-origin' || (h['content-type'] || '').split(';')[0] !== 'application/json') return { error: only };
    const a = Buffer.from(String(h['x-agenttales-key'] || '')), b = Buffer.from(this.key);
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? null : { again: true, error: 'This page is out of date. Reload it and send again. Your words are kept' };
  }
  async post(req) {
    const why = this.refuse(req.headers); if (why) return [403, why];
    let raw = ''; req.setEncoding('utf8');
    for await (const c of req) { raw += c; if (raw.length > BODY) return [413, { error: 'That answer is too long' }]; }
    let q; try { q = JSON.parse(raw); } catch { return [400, { error: 'That answer can’t be read' }]; }
    if (typeof q?.project !== 'string' || (q.card != null && typeof q.card !== 'string') ||
        typeof q.text !== 'string' || typeof q.once !== 'string')
      return [400, { error: 'That answer can’t be read' }];
    const s = this.watch.state.get(q.project), text = q.text.trim(), once = q.once.slice(0, 60);
    const id = q.card || null;
    const old = this.sent.find(a => a.once === once);
    if (old) return old.project === q.project && old.card === id && old.text === text
      ? [200, old] : [409, { error: 'That press was for a different answer.' }];
    if (!s?.board || !once) return [400, { error: 'That answer can’t be read' }];
    if (!s.project.board.canAnswer) return [400, { error: `${s.project.board.name} can’t take answers yet` }];
    if (!text) return [400, { error: 'Write something first' }];
    if (text.length > LIMIT) return [400, { error: `Please keep it under ${LIMIT.toLocaleString()} characters` }];
    // The board can change between page polls. Check before reserving this press.
    if (id) this.watch.read(s);
    const card = id && s.board.cards.find(c => c.id === id);
    const current = question(card);
    if (id && s.problem)
      return [409, { error: 'The board can’t be read just now. Try again when it’s available. Your words are kept.' }];
    if (id && q.question && current && q.question !== current)
      return [409, { error: 'The agent has asked something else since. Read it again. Your words are kept.' }];
    if (q.choice === true) {
      if (!current || current !== q.question || !card.waiting.choices?.some(c => c.text === q.text))
        return [409, { error: 'The agent has asked something else since. Read it and choose again.' }];
      if (this.sent.some(a => a.project === s.project.slug && a.question === current && a.state !== 'failed'))
        return [409, { error: 'You’ve already answered this.' }];
    }
    if (q.card && !card?.waiting) return [409, { error: 'That card isn’t waiting any more. Reload to see where it is. Your words are kept' }];
    if (this.sent.some(a => a.state === 'sending' && a.project === q.project && a.card === (card?.id || null))) return [409, { error: 'An answer to this is being sent now' }];
    const rec = { ref: 'at-' + crypto.randomBytes(4).toString('hex'), once, question: current, project: s.project.slug, card: card?.id || null, title: card?.title || 'Feedback', text, state: 'sending', say: 'Sending', at: new Date().toISOString() };
    this.sent.push(rec); this.keep();
    try { Object.assign(rec, await s.project.board.answer(s.project, card, text, rec.ref)); } catch (e) {
      let result;
      try { result = delivery(s.project.board.arrived(s.project, card, rec.ref)); }
      catch { e.uncertain = true; }
      Object.assign(rec, result || (e.uncertain || e.name === 'TimeoutError'
        ? { state: 'unsure', say: 'It may not have arrived. Look at the card before you send it again.' }
        : { state: 'failed', say: `Not sent. ${e.message}.` }));
    }
    if (rec.state === 'sent') this.watch.read(s);
    this.keep(); return [200, rec];
  }
}

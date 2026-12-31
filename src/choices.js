import { direction } from './words.js';

// Match words literally, including in column names with punctuation. Keep the
// agent's original spelling and punctuation for the button and the message.
const wordsOf = text => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// “Yes, go ahead” is still assent. “No extra charge” names an option.
const bare = /^[^\p{L}\p{N}]*(?:yes|yep|yeah|no|nope|ok|okay|go\s+ahead|sure|proceed|agreed|do\s+it|sounds\s+good|looks\s+good|good\s+to\s+go|no\s+thanks|yes\s+please)(?:$|\s*\p{P})/iu;

/** Reject the whole list if any answer is unclear. Never shorten a message to fit. */
export function choices(items) {
  if (!Array.isArray(items) || items.length < 2 || items.length > 6) return [];
  const result = [], seen = new Set();
  for (const item of items) {
    const value = typeof item === 'string' ? item : item?.text;
    if (typeof value !== 'string' || direction.test(value) || !value.isWellFormed() || /[\r\n\0]/.test(value)) return [];
    const text = value.trim();
    if (!text || text.length > 200 || seen.has(text) || bare.test(text) || bare.test(wordsOf(text))) return [];
    seen.add(text);
    result.push({ text, recommended: item.recommended === true });
  }
  return result.filter(x => x.recommended).length > 1 ? [] : result;
}

// Only a single pair can wrap a whole answer. Separate spans are part of its wording.
function unwrap(words) {
  return words.replace(/^(\*\*|`)(.*)\1$/, (whole, mark, inside) => inside.includes(mark) ? whole : inside);
}

export function choicesIn(before) {
  const lines = before.trimEnd().split(/\r?\n/);
  let fence = '', start = -1;
  for (const [i, line] of lines.entries()) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) fence = '';
    } else if (mark) fence = mark;
    else if (/^(Choices:|\*\*Choices:\*\*|## Choices:?)\s*$/i.test(line)) start = i;
  }
  if (start < 0 || fence) return [];
  const items = lines.slice(start + 1);
  if (!items[0]?.trim()) items.shift();
  const result = [];
  for (const line of items) {
    if (!/^(?:[-*]|\d+\.) /.test(line)) return [];
    const words = unwrap(line.slice(line.indexOf(' ') + 1).trim());
    const suffix = /\((?:recommended|my recommendation)\)$/i.exec(words);
    const text = unwrap(suffix ? words.slice(0, suffix.index).trimEnd() : words);
    result.push({ text, recommended: !!suffix });
  }
  return choices(result);
}

export const approvalColumn = name => /\b(?:approval|sign[\s‐‑-]*off)\b/i.test(name);

function then(text, first, second) {
  return text.split(/[.!?]/).some(sentence => {
    const m = first.exec(sentence);
    return m && second.test(sentence.slice(m.index + m[0].length));
  });
}

export function signOff(question, items, columns = []) {
  const destinations = Array.isArray(columns) ? columns.map(wordsOf).filter(Boolean) : [];
  function action(text) {
    const words = wordsOf(text);
    if (/\b(?:approv(?:e|al|ing|ed)|accept(?:ed|ing)?|merg(?:e|ing|ed)|land|signoff)\b/.test(words)) return true;
    if (then(text, /\bsign(?:ed|ing)?\b/i, /\boff\b/i)) return true;
    if (/\b(?:pull request|pr|squash)\b/.test(words)) return true;
    if (/\bmain\b/.test(words) && /\b(?:push|put|rebase|fast ?forward)\b/.test(words)) return true;
    if (/\b(?:mark|close|archive|finish)\b/.test(words) && /\b(?:card|task|done)\b/.test(words)) return true;
    if (/\b(?:ship|move) (?:it|this)\b|\bmove to\b|\bsend (?:it|this) back\b/.test(words)) return true;
    if (then(text, /\b(?:mov(?:e|ing)|put)\b/i, /\b(?:card|task|column|board|done)\b/i)) return true;
    return /\b(?:go|send|put|back|move|return)\b/.test(words) &&
      destinations.some(name => ` ${words} `.includes(` ${name} `));
  }
  return action(question) || items.some(({ text }) => action(text));
}

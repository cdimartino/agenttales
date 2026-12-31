/** A long stack of combining marks can paint across unrelated lines.
 * Limit the stack without changing the spelling of ordinary words. */
const scripts = 'Hebrew Arabic Syriac Thai Lao Myanmar Khmer Tibetan Devanagari Bengali Gurmukhi Gujarati Oriya Tamil Telugu Kannada Malayalam Sinhala Javanese Balinese Tai_Tham Cham Chakma'
  .split(' ').map(script => ({
    // The Arabic joining stroke (tatweel) has the Common script.
    letter: script === 'Arabic' ? /[\p{Script=Arabic}\u0640]/u : new RegExp(`\\p{Script=${script}}`, 'u'),
    mark: new RegExp(`\\p{Script_Extensions=${script}}`, 'u'),
    limit: script === 'Arabic' ? 4 : /Thai|Lao/.test(script) ? 3 : 6
  }));
const plain = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}]/u;
// Node 22.15 knows Unicode 16. Newer browsers already stack the new
// inherited accents in Combining Diacritical Marks Extended (Unicode 17).
const accents = String.raw`\p{M}\u1acf-\u1add\u1ae0-\u1aeb`;
const hasAccent = new RegExp('[' + accents + ']', 'u');
const stack = new RegExp('([^' + accents + '\\p{DI}]?)([' + accents + '\\p{DI}]+)', 'gu');
const shared = /[\p{Script=Inherited}\p{Script=Cyrillic}\u1acf-\u1add\u1ae0-\u1aeb]/u;

export const direction = /[\u202a-\u202e\u2066-\u2069]/u;
export function calm(text) {
  text = text.toWellFormed().replace(/[\u202a-\u202e\u2066-\u2069]/gu, '');
  // These spacing forms stack like accents in some fallback fonts.
  text = text.replace(/[\u06e5\u06e6\ufc5e-\ufc63\ufe70\ufe72\ufe74\ufe76\ufe78\ufe7a\ufe7c\ufe7e]{2,}/gu, run => run[0]);
  if (!hasAccent.test(text)) return text;
  // Default-ignorable characters (DI) can change how letters join. Keep
  // them, but count marks across them as the browser can still stack them.
  return text.replace(stack, (_, base, marks) => {
    const own = scripts.find(s => s.letter.test(base));
    const allowed = own?.mark ?? (plain.test(base) ? shared : null);
    // Count marks already in a composed letter, but keep the original base.
    if (/\p{Script=Hebrew}/u.test(base) && /[\u0591-\u05af]/u.test(marks))
      marks = marks.replace(/[\u0307\u0308]/gu, '');
    const seen = new Set(base.normalize('NFD').match(/\p{M}/gu));
    let word = base;
    for (const mark of marks) {
      if (/\p{DI}/u.test(mark)) { word += mark; continue; }
      if (seen.size >= (own?.limit ?? (/\p{Quotation_Mark}/u.test(base) ? 1 : 3))) continue;
      if (seen.has(mark) || (allowed && !allowed.test(mark))) continue;
      seen.add(mark);
      word += mark;
    }
    return word;
  });
}

/** JSON display text. A link's destination must never be rewritten, and
 * two different choices must not turn into buttons with the same value. */
export const shorten = (s, n = 100000) => s.length > n ? s.slice(0, n - 1).toWellFormed() + '…' : s;

export function calmly(key, value) {
  if (key === 'url') return value;
  if (key === 'choices' && Array.isArray(value) &&
      new Set(value.map(c => calm(c.text))).size !== value.length) return [];
  return typeof value === 'string' ? calm(shorten(value)) : value;
}

// Escape rather than remove controls inside machine-readable output.
export function printable(value, json = false) {
  return String(value).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/gu,
    c => json ? '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0') : '');
}

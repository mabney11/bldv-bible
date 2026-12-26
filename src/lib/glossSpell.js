// glossSpell.js — Translation Studio's spelling check, for the words INSIDE a gloss only (fieldy 2026-12-26: "a lightweight
// spellchecker that specifically is checking for my (glossed words in parens) so 'thayakam (over yout Burnt Offerings)' isnt
// possible without some type of pointout"). The transliterations outside the brackets are never judged. No DOM in here.
// The word list is gloss-words.txt (scripts/build-gloss-words.py), most used first; it is only downloaded when an editor opens.

const LETTER = 'A-Za-z\\u00C0-\\u024F';
const WORD_RE = new RegExp(`[${LETTER}]+(?:['’][${LETTER}]+)*`, 'g');
const fold = w => w.replace(/’/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** "the\nand\n…" -> { rank: Map(word -> place), list } */
export function makeDictionary(txt) {
  const list = txt.split(/\r?\n/).filter(Boolean);
  return { list, rank: new Map(list.map((w, i) => [w, i])) };
}

function known(word, dict, own) {
  const w = fold(word);
  if (w.length < 2) return true;
  const has = x => dict.rank.has(x) || own.has(x);
  return has(w) || (w.endsWith("'s") && has(w.slice(0, -2)));
}

/**
 * The glosses of a text: [{ start, end, head }]. A gloss runs from "(" to its ")". One that is not closed yet runs to the
 * end of the line, or up to the next pair ("(over your BaChatz (" -> "over your"), so it is checked while it is being typed.
 */
export function glossSpans(text) {
  const out = [];
  for (let i = text.indexOf('('); i >= 0; i = text.indexOf('(', i + 1)) {
    let j = i + 1;
    while (j < text.length && !'()\n'.includes(text[j])) j++;
    if (text[j] === '(') j = i + 1 + text.slice(i + 1, j).replace(/\S+\s*$/, '').length;     // that word is the next pair's own
    const head = /(\S+)\s*$/.exec(text.slice(0, i))?.[1] || '';
    out.push({ start: i + 1, end: j, head });
  }
  return out;
}

/** Misspelled gloss words: [{ start, end, word }]. `own` = Set of his added words, lower case. */
export function checkGlosses(text, dict, own = new Set()) {
  const bad = [];
  for (const g of glossSpans(text)) {
    const head = fold(g.head);
    for (const m of text.slice(g.start, g.end).matchAll(WORD_RE)) {
      const word = m[0];
      if (known(word, dict, own)) continue;
      // a name glossed with itself: "Nabal (Nabal)", "BaYahawah (in Yahawah)"
      if (word.length > 2 && /^[A-Z]/.test(word) && head.includes(fold(word))) continue;
      const start = g.start + m.index;
      bad.push({ start, end: start + word.length, word });
    }
  }
  return bad;
}

// ── suggestions ──────────────────────────────────────────────────────────────
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const KEY_AT = new Map(KEYS.flatMap((r, y) => [...r].map((c, x) => [c, [x + y * 0.5, y]])));
const near = (a, b) => {
  const p = KEY_AT.get(a), q = KEY_AT.get(b);
  return !!p && !!q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1;
};

// edits to turn a into b; a slip to the next key, two letters swapped and a doubled letter cost less
function distance(a, b, max) {
  let pp = null, p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      const x = a[i - 1], y = b[j - 1];
      let v = Math.min(
        p[j - 1] + (x === y ? 0 : near(x, y) ? 0.7 : 1),
        p[j] + (x === a[i - 2] ? 0.6 : 1),
        c[j - 1] + (y === b[j - 2] ? 0.6 : 1));
      if (pp && x === b[j - 2] && y === a[i - 2]) v = Math.min(v, pp[j - 2] + 0.7);
      c.push(v); if (v < low) low = v;
    }
    if (low > max) return Infinity;
    pp = p; p = c;
  }
  return p[b.length];
}

const likeCase = (word, s) =>
  word.length > 1 && word === word.toUpperCase() ? s.toUpperCase()
    : /^[A-Z]/.test(word) ? s[0].toUpperCase() + s.slice(1) : s;

/** Up to `n` corrections, likeliest first, in the letter case of the word as typed. */
export function suggest(word, dict, n = 5) {
  const w = fold(word), max = w.length < 5 ? 1.4 : 2;
  const found = [];
  dict.list.forEach((c, i) => {
    if (c.length < 2 || Math.abs(c.length - w.length) > 2) return;
    const d = distance(w, c, max);
    if (d <= max) found.push([d + (c[0] === w[0] ? 0 : 0.4) + Math.log2(i + 2) * 0.06, c]);
  });
  // two words run together: "ofthe" -> "of the"
  for (let k = 1; k < w.length; k++) {
    const a = dict.rank.get(w.slice(0, k)), b = dict.rank.get(w.slice(k));
    if (a < 4000 && b < 4000 && (k > 1 || 'ai'.includes(w[0])) && w.length - k > 1) found.push([1 + Math.log2(a + b + 2) * 0.06, `${w.slice(0, k)} ${w.slice(k)}`]);
  }
  return found.sort((x, y) => x[0] - y[0]).slice(0, n).map(f => likeCase(word, f[1]));
}

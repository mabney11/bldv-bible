// The Hebrew reading line's punctuation and quotation marks, read from the verse's English reading text
// (fieldy, 2026-12-10: "lets update the punctuations to be implied from the english transliteration … that way I can
// expect the hebrew to get better with time alongside the translations and I dont have to make changes in multiple
// places"). The English is "Word (gloss)" pairs in Hebrew order; the marks standing around a pair belong to its word:
//   "… HaGan (of the Garden), YaAmar (said) Alahayam (God): “Laa (do NOT) …"
//   -> HaGan + ",", Alahayam + ":", "“" + Laa.
// A mark after a pair (, ; : . ? ! — … ” ’ ) ) goes after that word; an opening quote / bracket right before a pair goes
// before it. English words outside a pair are skipped; their marks still go to the word before (closing) or after
// (opening). A pair is matched to a Hebrew word by its letters (case, hyphens and apostrophes ignored); a pair may
// cover several displayed words ("MawalaHaAlahayam") or several pairs one word ("Ath (…) Yahawah" = AthaYahawah).
// No pairs, or too few found among the words -> null (the caller keeps what it had).
import { computeWordParts } from '../components/WordBlock.jsx';

const PAIR_RE = /([\p{L}][\p{L}'’-]*)([‘’“”"']*)\s+\(([^()]*)\)/gu;
const CLOSERS = new Set([...',;:.?!—…”’)"\'']);
const norm = s => (s || '').toLowerCase().replace(/[^\p{L}]/gu, '');

// the marks of a stretch of English between two pairs: { close: marks for the word before, open: for the word after }
function splitGap(gap) {
  const om = gap.match(/(^|\s)([“‘"'(]+)$/u);
  const open = om ? om[2].replace(/"/g, '“').replace(/'/g, '‘') : '';
  const rest = om ? gap.slice(0, gap.length - om[2].length) : gap;
  // drop English words (their own apostrophes / hyphens with them), keep the marks in order
  const bare = rest.replace(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu, ' ');
  let close = '';
  for (const ch of bare) {
    if (!CLOSERS.has(ch)) continue;
    close += ch === '"' ? '”' : ch === "'" ? '’' : ch;
  }
  return { close, open };
}

export function wordForm(w) {
  return computeWordParts(w).transliterations.map(t => t.text).join('');
}

// words: one verse's /api/tokens word blocks, in order. english: that verse's reading text.
// Returns [{ b, a }] per word, or null.
export function punctFromEnglish(words, english) {
  const text = String(english || '');
  if (!words?.length || !text.trim()) return null;
  const pairs = [];
  PAIR_RE.lastIndex = 0;
  let m;
  while ((m = PAIR_RE.exec(text))) pairs.push({ start: m.index, end: m.index + m[0].length, key: norm(m[1]), mid: m[2] });
  if (!pairs.length) return null;

  const forms = words.map(w => norm(wordForm(w)));
  const out = words.map(() => ({ b: '', a: '' }));
  let cursor = 0;              // next word to look at
  let last = -1;               // last word a pair landed on
  let partial = null;          // { idx, acc } — pairs spelling one word between them
  let pendingOpen = '';
  let found = 0;

  const land = (idx) => { if (pendingOpen) { out[idx].b += pendingOpen; pendingOpen = ''; } last = idx; found++; };

  pairs.forEach((p, i) => {
    const gapStart = i ? pairs[i - 1].end : 0;
    const { close, open } = splitGap(text.slice(gapStart, p.start));
    if (close && last >= 0) out[last].a += close;
    pendingOpen += open;

    let idx = -1;
    if (partial) {
      // a particle written on its own in the English joins its word with a vowel: Ath + Yahawah = AthaYahawah
      const f = forms[partial.idx];
      const acc = f.startsWith(partial.acc + p.key) ? partial.acc + p.key : partial.acc + 'a' + p.key;
      if (f.startsWith(acc)) { idx = partial.idx; partial = forms[idx] === acc ? null : { idx, acc }; if (!partial) cursor = idx + 1; }
      else partial = null;
    }
    if (idx < 0 && p.key) {
      for (let j = cursor; j < Math.min(words.length, cursor + 5) && idx < 0; j++) {
        if (forms[j] === p.key) { idx = j; cursor = j + 1; break; }
        // one pair, several displayed words
        let acc = forms[j];
        for (let k = j + 1; k < Math.min(words.length, j + 4) && p.key.startsWith(acc) && acc.length < p.key.length; k++) {
          acc += forms[k];
          if (acc === p.key) { idx = k; if (pendingOpen) { out[j].b += pendingOpen; pendingOpen = ''; } cursor = k + 1; break; }
        }
        // several pairs, one displayed word
        if (idx < 0 && p.key.length >= 2 && forms[j].length > p.key.length && forms[j].startsWith(p.key)) {
          idx = j; partial = { idx: j, acc: p.key };
        }
      }
    }
    if (idx >= 0) {
      const wasLast = last === idx;
      land(idx);
      if (wasLast) found--;
    }
    // quotes written between a word and its gloss: Yawam” (day)
    if (p.mid && last >= 0) out[last].a += p.mid.replace(/"/g, '”').replace(/'/g, '’');
  });
  const { close } = splitGap(text.slice(pairs[pairs.length - 1].end));
  if (close && last >= 0) out[last].a += close;

  if (found < Math.max(1, Math.ceil(pairs.length * 0.6))) return null;
  return out;
}

// The same words with their punctBefore / punctAfter read from the English (unchanged when it cannot be read).
export function withEnglishPunct(words, english) {
  const marks = punctFromEnglish(words, english);
  if (!marks) return words;
  return words.map((w, i) => {
    const n = { ...w };
    delete n.punctBefore; delete n.punctAfter;
    if (marks[i].b) n.punctBefore = marks[i].b;
    if (marks[i].a) n.punctAfter = marks[i].a;
    n.punctFromEnglish = true;
    return n;
  });
}

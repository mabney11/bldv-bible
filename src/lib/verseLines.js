// verseLines.js — ONE source for a verse's two reading lines, as plain data:
//   hebrewLineWords(words) -> the "Hebrew" tab line (transliteration, morpheme colours, punctuation from the English)
//   paleoLineWords(words)  -> the "Paleo" tab line (Paleo letters, morpheme colours, marks, ending sof pasuq)
// The Detailed Verse page draws its HTML from these, and the corpus books (export-corpus-books.py, via
// scripts/books/extract-corpus-lines.mjs) print from them — so the printed books and the site cannot drift apart.
// `words` = one verse's /api/tokens word blocks, already through withEnglishPunct (lib/englishPunct.js).
import { computeWordParts } from '../components/WordBlock.jsx';

const PALEO_LETTER_RE = /[\u{10900}-\u{1091F}]/u;
const SOF_OR_PASEQ_RE = /^\s*[׃׀]\s*$/;
const MAQAF = '־';
// A maqaf is drawn as a centred dash on both lines (fieldy 2026-12-11: "centered between the words and bigger"): the Hebrew
// line gets an en dash ('maqaf' part, '-' in the copy text, as the English writes "Kay-Kah"); the Paleo line keeps ־ where it
// stands in the word (between Kay and Kah — it used to be moved to the end of the word) and flags it `maqaf`.

// [{ before, parts: [{ css, alt, text }], after }] — one entry per word that has letters.
// Sof pasuq / paseq are left out: the line ends with the English's own period (fieldy 2026-12-10); the Paleo line keeps ׃.
export function hebrewLineWords(words) {
  return (words || []).map(w => {
    const p = computeWordParts(w, { includeMarks: true });
    const parts = p.transliterations
      .filter(t => t && t.text && !SOF_OR_PASEQ_RE.test(t.text))
      .map(t => (t.text.trim() === MAQAF
        ? { css: 'maqaf', alt: false, text: '–' }
        : { css: t.css || '', alt: t.altAttr === '1', text: t.text }));
    return parts.length ? { before: w.punctBefore || '', parts, after: w.punctAfter || '' } : null;
  }).filter(Boolean);
}

// [{ glyphs: [{ css, alt, paleo, isMark }], mark }] — letters in reading order (right to left when drawn).
// A component with no Paleo letter is a mark drawn as itself (isMark); `mark` = the word's trailing mark (maqaf, sof
// pasuq …). The HEB edition (NT, Apocrypha …) has no punctuation rows, so a verse with no sof pasuq gets one on its
// last word (fieldy, 2026-12-10: "for the paleo I expect the standard punctuation like is used in the old testament").
export function paleoLineWords(words) {
  const list = words || [];
  const hasSof = list.some(w => (w.components || []).some(c => (c?.paleo || '').includes('׃')));
  const out = list.map(w => {
    // includeMarks: a mark stays where it stands in the word (a maqaf between two joined words stays between them)
    const parts = computeWordParts(w, { includeMarks: true });
    const glyphs = parts.compDescs.map(c => {
      const paleo = String(c.paleo || '');
      return { css: c.css || '', alt: c.altAttr === '1', paleo, isMark: !PALEO_LETTER_RE.test(paleo), maqaf: paleo.trim() === MAQAF };
    });
    return glyphs.length ? { glyphs, mark: '' } : null;
  }).filter(Boolean);
  if (out.length && !hasSof) {
    const last = out[out.length - 1];
    out[out.length - 1] = { ...last, mark: (last.mark || '') + '׃' };
  }
  return out;
}

// The plain transliterated sentence ("BaRaashayath YaBaraa …") — copy/paste text.
export function hebrewLineText(lineWords) {
  return lineWords.map(w => `${w.before}${w.parts.map(p => (p.css === 'maqaf' ? '-' : p.text)).join('')}${w.after}`).join(' ');
}

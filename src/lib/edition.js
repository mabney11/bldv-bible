/**
 * edition — which English the reader and its exports show (fieldy, 2026-12-13):
 *   'bld'    his BLD translation (authentic + ongoing): translation.db, what the reader always showed
 *   'mirror' the common-English mirror: KJV 1769 where it lines up, else the public-domain English a
 *            book was loaded with (server /api/mirror/*, baked by scripts/build-english-mirror.py).
 * "when on the tab, I want it marked that this is not maintained or translated by the author
 * maintaining the BLD version it is only available as a cross reference because a verse in one
 * translation MUST generally say the same things across the translations of the same source that
 * neither party originally wrote".
 *
 * Also the plain-text form of any set of verses: "[1] In the beginning …", one verse a line.
 */
import { TRANSLATOR } from '../components/TranslatedMark.jsx';
import { apiTransChapter, apiTransBookText, apiMirrorChapter, apiMirrorBook } from './api.js';
import { verseRuns } from './verseCard.js';

export const EDITION_KEY = 'reader-edition';
export const EDITIONS = [
  { id: 'bld', label: 'BLD', long: 'BLD translation', note: `${TRANSLATOR.name}'s translation` },
  { id: 'mirror', label: '≡', long: 'Common English', note: 'cross-reference (KJV and other public-domain English)' },
];
export const editionLabel = id => (id === 'mirror' ? 'Common English (cross-reference)' : 'BLD Bible');

export const MIRROR_NOTICE_HEAD = 'Common English — a cross-reference, not the BLD translation';
export const MIRROR_NOTICE =
  `This text is not maintained or translated by ${TRANSLATOR.name}, who keeps the BLD version. It is here only ` +
  'as a cross-reference: translations of the same source, which neither translator wrote, must say ' +
  'generally the same things in every verse.';
export const MIRROR_NOTICE_SHORT = `Common English cross-reference — not the BLD translation, not maintained by ${TRANSLATOR.name}.`;

// The mirror button names the English it shows (fieldy, 2026-12-16: "BLD | KJV ... ASV if ASV, AIT").
// A chapter can mix sources (KJV with an AI-filled gap); the button names the one most of its verses use.
export const MIRROR_SHORT = { kjv: 'KJV', asv: 'ASV', web: 'WEB', whiston: 'Whiston', 'ai-geez': 'AIT', 'ai-heb': 'AIT', claude: 'AIT', pd: 'PD' };
export function mirrorLabel(verses, sources) {
  const n = new Map();
  for (const v of verses || []) if (v && v.source && (v.text || '').trim()) n.set(v.source, (n.get(v.source) || 0) + 1);
  if (!n.size) return { short: '≡', title: 'Common English — a cross-reference, not the BLD translation' };
  const top = [...n.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const long = id => (sources || []).find(s => s.id === id)?.label || MIRROR_SHORT[id] || id;
  const others = [...n.keys()].filter(id => id !== top).map(long);
  return {
    short: MIRROR_SHORT[top] || 'Eng',
    title: `${long(top)}${others.length ? ` (also ${others.join(', ')})` : ''} — a cross-reference, not the BLD translation`,
  };
}

export function readEdition(sp) {
  const u = sp?.get?.('ed');
  if (u === 'mirror' || u === 'bld') return u;
  try { const v = localStorage.getItem(EDITION_KEY); if (v === 'mirror' || v === 'bld') return v; } catch { /* */ }
  return 'bld';
}
export function saveEdition(ed) { try { localStorage.setItem(EDITION_KEY, ed); } catch { /* */ } }

// The reader reads "word (gloss)" as a Hebrew word and its gloss. Ordinary English has real
// parentheses ("his own (graven image)") — a word joiner after the word keeps it from reading as a pair.
const WJ = '⁠';
export const mirrorSafe = t => String(t || '').replace(/([^\s(])(\s+\()/g, `$1${WJ}$2`);
export const stripJoiners = t => String(t || '').replace(/⁠/g, '');

/** A verse as one plain line of text in the gloss mode: Both "Word (gloss)", Hebrew only, English only. */
export function plainVerse(text, glossMode = 'both', edition = 'bld') {
  const raw = stripJoiners(text);
  if (edition === 'mirror' || glossMode === 'both') {
    let depth = 0;
    return raw.replace(/[<>]/g, ch => {
      if (ch === '<') { depth++; return depth % 2 ? '“' : '‘'; }
      const g = depth % 2 ? '”' : '’'; depth = Math.max(0, depth - 1); return g;
    }).replace(/\s+/g, ' ').trim();
  }
  return verseRuns(raw, glossMode).map(r => r.text).join('').replace(/\s+/g, ' ').trim();
}

/**
 * sections: [{ title: 'Ezekiel 23', verses: [{ verse, text }] }]
 * -> "Ezekiel 23 — BLD Bible\n\n[1] …\n[2] …"
 */
export function plainText(sections, { glossMode = 'both', edition = 'bld', site = 'bldbible.com' } = {}) {
  const out = [];
  for (const s of sections) {
    out.push(`${s.title} — ${editionLabel(edition)}`);
    out.push('');
    for (const v of s.verses) {
      const t = plainVerse(v.text, glossMode, edition);
      out.push(t ? `[${v.verse}] ${t}` : `[${v.verse}]`);
    }
    out.push('');
  }
  if (edition === 'mirror') out.push(MIRROR_NOTICE_SHORT);
  out.push(site);
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Verses of a chapter in an edition: [{verse, text, source?}] (verse 0 = a superscription, kept first). */
export async function chapterVerses(book, chapter, edition) {
  const d = edition === 'mirror' ? await apiMirrorChapter(book, chapter) : await apiTransChapter(book, chapter);
  return {
    verses: (d?.verses || []).filter(v => (v.text || '').trim()).map(v => ({ verse: v.verse, text: v.text, source: v.source }))
      .sort((a, b) => a.verse - b.verse),
    sources: d?.sources || [],
  };
}
export async function bookChapters(book, edition) {
  const d = edition === 'mirror' ? await apiMirrorBook(book) : await apiTransBookText(book);
  return {
    chapters: (d?.chapters || []).slice().sort((a, b) => a.chapter - b.chapter)
      .map(c => ({ chapter: c.chapter, verses: (c.verses || []).filter(v => (v.text || '').trim()).sort((a, b) => a.verse - b.verse) })),
    sources: d?.sources || [],
  };
}

/** [{book_id, chapter, verse}] refs (a search's results) -> sections, one per run of verses in a chapter. */
export async function refSections(refs, edition, nameOf) {
  const byCh = new Map();
  for (const r of refs) {
    const k = `${r.book_id}:${r.chapter}`;
    if (!byCh.has(k)) byCh.set(k, { book_id: r.book_id, chapter: r.chapter, want: new Set() });
    byCh.get(k).want.add(r.verse);
  }
  const loaded = new Map();
  const sources = new Map();
  await Promise.all([...byCh.values()].map(async c => {
    const d = await chapterVerses(c.book_id, c.chapter, edition);
    loaded.set(`${c.book_id}:${c.chapter}`, new Map(d.verses.map(v => [v.verse, v])));
    for (const s of d.sources) sources.set(s.id, s);
  }));
  const sections = [];
  let cur = null;
  for (const r of refs) {
    const v = loaded.get(`${r.book_id}:${r.chapter}`)?.get(r.verse);
    const same = cur && cur.book_id === r.book_id && cur.chapter === r.chapter && cur.last + 1 === r.verse;
    if (!same) {
      cur = { book_id: r.book_id, chapter: r.chapter, first: r.verse, last: r.verse, verses: [] };
      sections.push(cur);
    }
    cur.last = r.verse;
    cur.verses.push({ verse: r.verse, text: v?.text || '' });
  }
  for (const s of sections) {
    const name = nameOf(s.book_id);
    s.title = s.first === s.last ? `${name} ${s.chapter}:${s.first}` : `${name} ${s.chapter}:${s.first}–${s.last}`;
  }
  return { sections, sources: [...sources.values()] };
}

/**
 * NovelText — the app's own English ("Novel English") rendered the way the
 * novel Reader shows it, anywhere a verse is quoted outside the Reader:
 * each "root (gloss)" pair gets the transliterated Hebrew/Aramaic root in the
 * reader's gold (.novel-root, same tokens as Reader.css's .rd-root) and the
 * English gloss plain; an EMPTY gloss ("Yahawah ()") drops its dangling parens,
 * exactly as Reader.jsx's renderVerseNodes does; a head word written in
 * Paleo-Hebrew letters is drawn with the site's own glyphs.
 * fieldy, 2026-09-24: "lets ensure glosses are properly colored like my novel
 * reader (this should be the case app-wide)".
 * Snippet-sized on purpose — no quote-nesting blocks (that stays Reader/VersePage's
 * renderVerseNodesWithQuotes, which lays out a whole passage).
 */
import { paleoToSVG } from '../lib/paleoGlyphs.js';
import './NovelText.css';

// Same pattern as Reader.jsx's GLOSS_RE (kept identical on purpose).
const GLOSS_RE = /([A-Za-zÀ-ɏ\u{10900}-\u{1091F}][A-Za-zÀ-ɏ\u{10900}-\u{1091F}'’-]*)([‘’“”"']*)\s+\(([^()]*)\)/gu;
const PALEO_RE = /[\u{10900}-\u{1091F}]/u;

export function novelNodes(text, keyPrefix = 'n', highlight = null, markRe = null) {
  const t = String(text ?? '');
  const out = [];
  let last = 0, k = 0, m;
  // markRe (a /g RegExp): plain English between the pairs has each match wrapped in <mark class="novel-find">
  // (the Reader / Detailed Verse search box, 2026-12-10); a pair whose word or gloss matches is lit whole
  const plain = s => {
    if (!markRe || !s) return [s];
    const parts = []; let p = 0, mm; markRe.lastIndex = 0;
    while ((mm = markRe.exec(s))) {
      if (!mm[0].length) { markRe.lastIndex++; continue; }
      if (mm.index > p) parts.push(s.slice(p, mm.index));
      parts.push(<mark className="novel-find" key={`${keyPrefix}f${k++}`}>{mm[0]}</mark>);
      p = mm.index + mm[0].length;
    }
    if (p < s.length) parts.push(s.slice(p));
    return parts;
  };
  const hits = s => { if (!markRe) return false; markRe.lastIndex = 0; const r = markRe.test(s); markRe.lastIndex = 0; return r; };
  GLOSS_RE.lastIndex = 0;
  while ((m = GLOSS_RE.exec(t))) {
    const [full, heb, quote, gloss] = m;
    if (m.index > last) out.push(...plain(t.slice(last, m.index)));
    const pair = [];
    pair.push(PALEO_RE.test(heb)
      ? <span className="novel-root" dir="rtl" key={`${keyPrefix}${k++}`} dangerouslySetInnerHTML={{ __html: paleoToSVG(heb) }} />
      : <span className="novel-root" key={`${keyPrefix}${k++}`}>{heb}</span>);
    if (quote) pair.push(quote);
    if (gloss.trim()) pair.push(` (${gloss.trim()})`);
    // highlight(word) -> the Root page's hit: the word AND its gloss lit gold (fieldy, 2026-10-30)
    if (highlight && highlight(heb)) out.push(<mark className="novel-hit" key={`${keyPrefix}h${k++}`}>{pair}</mark>);
    else if (markRe && (hits(heb) || hits(gloss))) out.push(<mark className="novel-find" key={`${keyPrefix}h${k++}`}>{pair}</mark>);
    else out.push(...pair);
    last = m.index + full.length;
  }
  if (last < t.length) out.push(...plain(t.slice(last)));
  return out;
}

export default function NovelText({ text, as: Tag = 'span', className = '', highlight = null, markRe = null, ...rest }) {
  return <Tag className={`novel-text ${className}`} {...rest}>{novelNodes(text, 'n', highlight, markRe)}</Tag>;
}

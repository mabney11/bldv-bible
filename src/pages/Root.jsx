import { chapterName } from '../lib/bookName.js';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTheme } from '../hooks/useTheme.js';
import { usePaleoMode } from '../hooks/usePaleoMode.js';
import { useLocalStorageNumber } from '../hooks/useLocalStorageNumber.js';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { useSwipeNav } from '../hooks/useSwipeNav.js';
import { usePageTitle, pageTitle } from '../hooks/usePageTitle.js';
import { BOOK_NAMES, translit } from '../lib/books.js';
import { nameTranslit } from '../lib/nameForms.js';
import { buildBookSlugs, bookToParam } from '../lib/bookSlug.js';
import { paleoToSVG, getPaleoMode } from '../lib/paleoGlyphs.js';
import {
  apiDefinitions, apiBookOrder,
  apiRootList,    apiRootDetail,    apiRootVerses,
  apiSurfaceList, apiSurfaceDetail, apiSurfaceExplorerVerses,
  apiStrongs, apiTokens, apiTransVerse,
} from '../lib/api.js';
import './Root.css';
import NovelText from '../components/NovelText.jsx';
import RootAdminEdit from '../components/RootAdminEdit.jsx';
import AnatomyAdminEdit from '../components/AnatomyAdminEdit.jsx';
import { getAdminStatus } from '../lib/localOverlay.js';
import RootCardDialog from '../components/RootCardDialog.jsx';
import CompareVersions from '../components/CompareVersions.jsx';

// ─────────────────────────────────────────────────────────────────────────────
// Root / Surface explorer — BibleHub-style.
//
// Data model (set by the server's /api/root-explorer/* and surface-explorer/*
// endpoints — see server.js for the contract):
//   list      : { roots: [{root, count, strongs, len}], total }        ← sidebar
//   detail    : { root, lexicon, lemmaTranslit, strongs, total, surfaces, by_book, prev, next }
//   verses    : { total, offset, limit, hasMore, verses: [{book_id, book_name,
//                  chapter, verse, hit_ordinals, words, translation}] }
//
// `words` is the same shape /api/tokens returns from groupSurfaceTokens:
//   { verse, word, token_ordinal, strongs, components: [{paleo, translit,
//     translation, css, sn, token_ordinal}] }
// so RootWordBlock below works without re-shaping.
//
// The legacy /api/root etc. endpoints are NOT used here. They had counting
// bugs (H1 reported 48 occ instead of 1253) and used flawed nav heuristics
// (Aazarak as a root). The new endpoints aggregate from token_surfaces.root_paleo
// which gives exact counts and a clean 2-4 paleo-letter root list.
// ─────────────────────────────────────────────────────────────────────────────

const SUFFIX_PREFIX = ['nme-', 'prs-', 'vbe-', 'uvf-'];
const isSuffix = css => SUFFIX_PREFIX.some(p => css && css.startsWith(p));

// Adapter: the verses endpoint returns "word blocks" each containing
// `sourceTokens[]` (the real corpus tokens that flushed into this block).
// We pass that through unchanged so RootWordBlock can render ONE surf link
// per underlying token with its TRUE surface form — never a fabricated
// lemma concatenation. (The legacy fallback path that built word_raw from
// component paleos has been removed; if you're seeing dead links it's
// because sourceTokens is missing — server is out of date.)
const normSn = x => { const m = String(x || '').match(/^H?0*(\d+)([a-z]?)$/i); return m ? `H${m[1]}${m[2].toLowerCase()}` : ''; };
// A word block is the hit when ANY of its tokens is (a hit folded in front of another word, like 𐤌𐤅𐤋 in
// MawalaHaAlahayam, used to light nothing: the block's own ordinal and root belong to the word after it),
// or when one of its components carries this page's number (fieldy, 2026-10-30: gold on the match all the time)
function wordBlockToToken(wb, isHitOrdinal, pageSn) {
  const sn = normSn(pageSn);
  const comps = wb.components || [];
  const src = wb.sourceTokens || [];
  const isOrd = o => !!isHitOrdinal && o != null && isHitOrdinal(o);
  // the hit TOKENS of this block: a hit ordinal, or a source token carrying this page's number
  const hitOrds = new Set(src.filter(s => isOrd(s.token_ordinal) || (sn && normSn(s.strongs) === sn)).map(s => s.token_ordinal));
  if (isOrd(wb.token_ordinal)) hitOrds.add(wb.token_ordinal);
  // the hit COMPONENTS: carrying this page's number, or belonging to a hit token. The root is used only for a
  // block that is one token — in MawalaHaAlahayam the root is Alahayam, and lighting it lit every Alahayam (2026-10-30)
  let hitComp = comps.map(c => (!!sn && normSn(c.sn) === sn) || (c.token_ordinal != null && hitOrds.has(c.token_ordinal)));
  const single = src.length <= 1;
  if (!hitComp.some(Boolean) && hitOrds.size && single) hitComp = comps.map(c => c.css === 'root');
  return {
    hitSn: sn,
    hitComp,
    // word_raw is kept for back-compat with WordBlock's SVG rendering path,
    // but the surf-link logic uses sourceTokens instead. This is the lemma-
    // concatenation, not the corpus surface form — that's why we needed
    // sourceTokens in the first place.
    word_raw: (wb.components || []).map(c => c.paleo || '').join(''),
    strongs: wb.strongs || '',
    token_ordinal: wb.token_ordinal,
    components: wb.components || [],
    sourceTokens: src,
    isHit: hitOrds.size > 0 || hitComp.some(Boolean),
  };
}
// the English pair(s) to light: the hit block's whole form, or the hit component's own transliteration inside a word
function englishHitTest(tokens) {
  const whole = new Set(), parts = new Set();
  for (const t of tokens) {
    if (!t.isHit) continue;
    const cs = t.components || [], hc = t.hitComp || [];
    // the whole word only when the whole block is the hit (every lettered part), never because one part of it is
    if (cs.every((c, i) => hc[i] || c.isMark || !c.paleo)) whole.add(cs.map(c => c.translit || '').join('').toLowerCase().replace(/[^a-z]/g, ''));
    cs.forEach((c, i) => {
      if (!hc[i]) return;
      const x = (c.translit || '').toLowerCase();
      if (x.length >= 3) parts.add(x);
      // a chip inside a word ends in its joining vowel ("Mawala" in MawalaHaAlahayam); the English writes "Mawal"
      if (x.length >= 4 && /a$/.test(x)) parts.add(x.slice(0, -1));
    });
  }
  if (!whole.size && !parts.size) return null;
  // a pair matches as the whole word, or as the hit part standing at the start or end of it (after its prefixes) —
  // not anywhere inside an unrelated word
  return w => {
    const x = String(w || '').toLowerCase().replace(/[^a-z]/g, '');
    if (whole.has(x)) return true;
    // the hit part anywhere in the joined word ("Al-MawalaPanayam", "WaIlaChalaqahath"); a 3-letter part only at an edge
    for (const p of parts) if (x === p || x.startsWith(p) || x.endsWith(p) || (p.length >= 4 && x.includes(p))) return true;
    return false;
  };
}

// ── Word-block renderer ─────────────────────────────────────────────────────
// Renders ONLY what the server emitted; never re-derives roots or glosses.
function RootWordBlock({ token, isHit }) {
  const useSvg = getPaleoMode() === 'mobile';
  const raw   = token.word_raw || '';
  const sn    = token.strongs ? token.strongs.replace(/^H+/, 'H') : '';
  const comps = token.components || [];

  const content = useMemo(() => {
    if (!comps.length) {
      const glyph = useSvg
        ? paleoToSVG(raw, 'var(--paleo-size)')
        : `<span class="glyph root">${raw}</span>`;
      const sub = `<span class="sub-tl">${raw}</span>`;
      return { glyph, sub };
    }

    // Alternating-color bookkeeping for prefix/suffix readability.
    let prefixIdx = 0, suffixIdx = 0, rootSeen = false;
    const rootIdx = comps.findIndex(c => c.css === 'root');

    const hitComp = token.hitComp || [];
    const glyph = comps.map((c, ci) => {
      const isRoot = c.css === 'root';
      const hitClass = (isHit && hitComp[ci]) ? ' glyph-hit' : '';
      let altIdx = 0;
      if (!isRoot && !isSuffix(c.css) && !rootSeen) altIdx = prefixIdx++;
      else if (isSuffix(c.css) && rootSeen) altIdx = suffixIdx++;
      else if (isRoot) rootSeen = true;
      const altAttr = altIdx % 2 === 1 ? ' data-alt="1"' : '';
      const inner = useSvg ? paleoToSVG(c.paleo, 'var(--paleo-size)') : c.paleo;
      return `<span class="glyph ${c.css}${hitClass}"${altAttr} style="display:inline-flex">${inner}</span>`;
    }).join('');

    prefixIdx = 0; suffixIdx = 0; rootSeen = false;
    const tlHTML = comps.map((c, i) => {
      // Mark tokens (maqaf ־, sof-pasuq ׃, paseq …) carry no real transliteration
      // to show here — their glyph already renders on the line above. Mirrors
      // components/WordBlock.jsx's isMark skip; this page duplicates that logic.
      if (c.isMark) return '';
      const tl = c.translit || '';
      let altIdx = 0;
      if (c.css !== 'root' && !isSuffix(c.css) && i < rootIdx) altIdx = prefixIdx++;
      else if (isSuffix(c.css)) altIdx = suffixIdx++;
      const altAttr = altIdx % 2 === 1 ? ' data-alt="1"' : '';
      return `<span class="${c.css}"${altAttr}>${tl}</span>`;
    }).join('');

    const rootComp = comps.find(c => c.css === 'root') || comps[0];
    const cleanTrans = (rootComp ? (rootComp.translation || '') : '').replace(/^\[|\]$/g, '');

    let p2 = 0, s2 = 0, rs2 = false;
    const modLabels = comps.filter(c => c.css !== 'root' && !c.isMark).map(c => {
      const lbl = (c.translation || '').replace(/^\[|\]$/g, '');
      if (!lbl) return '';
      let ai = 0;
      if (!isSuffix(c.css) && !rs2) ai = p2++;
      else if (isSuffix(c.css)) ai = s2++;
      const altAttr = ai % 2 === 1 ? ' data-alt="1"' : '';
      return `<span class="${c.css}"${altAttr}>${lbl}</span>`;
    }).filter(Boolean);

    let sub = `<span class="sub-tl">${tlHTML}</span>`;
    if (cleanTrans || modLabels.length) {
      sub += ' <span class="brk">(</span>';
      if (cleanTrans) sub += `<span class="${rootComp ? rootComp.css : 'root'}">${cleanTrans}</span>`;
      if (modLabels.length) {
        if (cleanTrans) sub += ' <span class="brk">[</span>';
        sub += modLabels.join('<span class="brk">-</span>');
        if (cleanTrans) sub += '<span class="brk">]</span>';
      }
      sub += '<span class="brk">)</span>';
    }
    return { glyph, sub };
  }, [comps, isHit, useSvg, raw, token.hitComp]);

  const snLinks = useMemo(() => {
    const seen = new Set(); const links = [];
    comps.forEach(c => { if (c.sn && !seen.has(c.sn)) { seen.add(c.sn); links.push({ sn: c.sn, css: c.css }); } });
    // every word in the block shows its own number, not only its "the" / "and" (H9009 / H9000 — 2026-12-17)
    const isVirtual = x => parseInt(String(x).replace(/^H/i, ''), 10) >= 9000;
    for (const t of token.sourceTokens || []) {
      const x = t.strongs ? 'H' + String(t.strongs).replace(/^H+/i, '') : '';
      if (x && !isVirtual(x) && !seen.has(x)) { seen.add(x); links.push({ sn: x, css: 'root' }); }
    }
    if (sn && !isVirtual(sn) && !seen.has(sn)) { seen.add(sn); links.push({ sn, css: 'root' }); }
    if (!links.length && sn) links.push({ sn, css: 'root' });
    // real numbers first, grammar codes last
    return links.sort((a, b) => isVirtual(a.sn) - isVirtual(b.sn));
  }, [comps, sn, token.sourceTokens]);

  return (
    <div className={`word-block ${isHit ? 'hit-token' : ''}`}>
      <div className={`paleo-line ${isHit ? 'is-hit' : ''}`} dangerouslySetInnerHTML={{ __html: content.glyph }} />
      <div className="sub-line" dangerouslySetInnerHTML={{ __html: content.sub }} />
      {(snLinks.length || token.sourceTokens?.length) && (
        <div className="sn-bdg sn-bdg-hover">
          {snLinks.map(l => {
            const n = parseInt(String(l.sn).replace(/^H/i, ''), 10);
            if (!isNaN(n) && n >= 9000) {
              // Grammar/virtual code (connector, preposition, article) — the
              // root index deliberately excludes these, so there's no page to
              // link to. Show the badge without a link instead of a 404.
              return (
                <span key={l.sn} className={`sn-link ${l.css} sn-virtual`}
                      title="Grammar/virtual code — no root entry"
                      style={{ opacity: 0.6, cursor: 'default' }}>{l.sn}</span>
              );
            }
            return (
              <a key={l.sn} href={`/roots?sn=${l.sn}`} className={`sn-link ${l.css}`}>{l.sn}</a>
            );
          })}
          {/* One "surf" link for the whole written word — the merged surface
              (all its morphemes joined), which is how surfaces are now keyed.
              Passing a single morpheme would miss the word-level index. */}
          {token.sourceTokens?.length > 0 && (() => {
            const merged = (token.sourceTokens || []).map(s => s.word_raw || '').join('');
            if (!merged) return null;
            const qs = new URLSearchParams({ word: merged });
            return (
              <a key={`surf_${merged}`}
                 href={`/surfaces?${qs}`}
                 className="surf-link-bdg"
                 title={`Browse surface ${merged}`}
              >surf</a>
            );
          })()}
        </div>
      )}
    </div>
  );
}

// ── Verse card — one row per occurrence ─────────────────────────────────────
function VerseCard({ verse, onVerseClick }) {
  const hitSet = useMemo(() => new Set(verse.hit_ordinals || []), [verse.hit_ordinals]);
  const tokens = useMemo(
    () => (verse.words || []).map(wb => wordBlockToToken(wb, ord => hitSet.has(ord))),
    [verse.words, hitSet]
  );
  return (
    <div className="verse-card">
      <div className="verse-ref">
        <a href={`/?book=${verse.book_id}&chapter=${verse.chapter}&verse=${verse.verse}`}
           onClick={onVerseClick}>
          {chapterName(verse.book_name || BOOK_NAMES[verse.book_id]) || `Book ${verse.book_id}`} {verse.chapter}:{verse.verse}
        </a>
        {verse.translation && verse.translation.text && (
          <span className="verse-translation"> — <NovelText text={verse.translation.text} /></span>
        )}
      </div>
      <div className="verse-tokens">
        {tokens.map((t, i) => (
          <RootWordBlock key={i} token={t} isHit={t.isHit} />
        ))}
      </div>
    </div>
  );
}

// ── Root summary card ───────────────────────────────────────────────────────
// "I like the card-like details that my word-by-word shows for scripture
// details and would like the same at the lexicon/root level, instead of
// seeing a verse as the first thing … the detailed card can be rendered."
// Same label/value stack as VersePage's word-by-word cards, one level up.
// Rows, in fieldy's order (2026-09-07): Root · Transliteration · Definition ·
// Root first usage (+ the number it's tagged with) · This context · Strong's #
// (every number under these letters — count, curated definition, own first
// verse; this page's number highlighted) · Occurrences.
//
// Definition is curated-only (server's rootDefinitionForSN: homographs.json →
// lexicon.json → placeholder); an uncurated number shows the bare root paleo,
// same convention as every reader in the app.
//
// "This context" = the verse the reader came here FROM (?ref=book:ch:v, set
// by the word-by-word Strong's links) or, failing that, the hit currently
// open in the centerpiece below — so the card always names the verse whose
// reading it is summarising.
function RootCard({ detail, idToSlug, context, onPickSn, backVerses = [] }) {
  const useSvg = getPaleoMode() === 'mobile';
  // What builds this number up (dictionary derivation, rendered our way):
  // H1035 = Bayath [house] H1004 + Lacham [bread] H3899 — "house of bread".
  const [anatomy, setAnatomy] = useState(null);
  const [anatTick, setAnatTick] = useState(0);   // bumped after an admin edit -> refetch past the browser cache
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => { getAdminStatus().then(s => setIsAdmin(!!s.isAdmin)).catch(() => {}); }, []);
  useEffect(() => {
    let live = true;
    if (!anatTick) setAnatomy(null);
    if (detail?.sn) apiStrongs(detail.sn, anatTick > 0).then(a => { if (live) setAnatomy(a); }).catch(() => {});
    return () => { live = false; };
  }, [detail?.sn, anatTick]);
  useEffect(() => { setAnatTick(0); }, [detail?.sn]);
  const root = detail.root || '';
  // a hyphenated compound shows its parts with the dash: 𐤄𐤓-𐤀𐤋 (fieldy, 2026-11-05)
  const shownRoot = anatomy?.isCompound && anatomy.paleo ? anatomy.paleo : root;
  const rootGlyph = useMemo(
    () => (useSvg ? paleoToSVG(shownRoot, '1em') : `<span class="glyph root">${shownRoot}</span>`),
    [shownRoot, useSvg]
  );
  const verseHref = loc => `/${bookToParam(loc.book_id, idToSlug)}/${loc.chapter}/${loc.verse}`;
  const locLabel  = loc => `${chapterName(loc.book_name || BOOK_NAMES[loc.book_id]) || `Book ${loc.book_id}`} ${loc.chapter}:${loc.verse}`;

  const [savedDef, setSavedDef] = useState(null);
  useEffect(() => { setSavedDef(null); }, [detail.sn]);
  const def = savedDef != null ? { text: savedDef, src: 'saved' } : (detail.definition || { text: '', src: 'none' });
  const first = detail.first_by_letters || null;
  const homographs = detail.homographs?.length
    ? detail.homographs
    : [{ sn: detail.sn, count: detail.total, definition: def, first: detail.first_by_sn }];

  // ── the card as a picture (front: this summary; back: a verse with its Paleo) — fieldy, 2026-11-05
  const [imgOpen, setImgOpen] = useState(false);
  const translitText = anatomy?.isCompound ? anatomy.translit : nameTranslit(detail.sn, root);
  const cardSummary = useMemo(() => ({
    sn: detail.sn, total: detail.total, translit: translitText,
    // a compound shows its parts: 𐤄𐤓-𐤀𐤋, built from Har (Mountain [H2022]) + Al (Alahayam [H410])
    root: anatomy?.isCompound && anatomy.paleo ? anatomy.paleo : root,
    parts: (anatomy?.isCompound ? (anatomy.parts || []) : []).map(p => ({ sn: p.sn, translit: p.translit, gloss: p.gloss || p.kjv || '' })),
    definition: def.text || '',
    first: first ? locLabel(first) : '', firstSn: first?.sns?.[0] || '',
    snFirst: detail.first_by_sn ? locLabel(detail.first_by_sn) : '',
    context: context ? locLabel(context) : '',
    homographs: homographs.map(h => ({ sn: h.sn, count: h.count, definition: h.definition?.text || '', first: h.first ? locLabel(h.first) : '' })),
    url: `https://www.bldbible.com/roots?sn=${encodeURIComponent(detail.sn)}`,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [detail.sn, detail.total, root, translitText, def.text, first, context, homographs.length, anatomy]);
  // The back of the card is a FIRST USAGE (fieldy, 2026-11-05: "lets keep first root usage for all roots" /
  // "i should know whats the first usage of h2027 since its available in the card"): the root's first usage,
  // and the first usage of every Strong's number sharing these letters — each one fetched as its verse
  // (/api/tokens word blocks + the reader's English), whether or not it is in the page's occurrence list.
  const firstTargets = useMemo(() => {
    const out = [], seen = new Set();
    const add = (loc, sns, label, short) => {
      if (!loc || !loc.book_id) return;
      const key = `${loc.book_id}:${loc.chapter}:${loc.verse}:${sns.join(',')}`;
      if (seen.has(key)) return; seen.add(key);
      out.push({ key, loc, sns, label, short: `${short} · ${locLabel(loc)}` });
    };
    if (first) add(first, first.sns?.length ? first.sns : [detail.sn], 'Root first usage', 'Root');
    for (const h of homographs) if (h.first) add(h.first, [h.sn], `${h.sn} first usage`, h.sn);
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.sn, first, homographs.length]);
  const [firstVerses, setFirstVerses] = useState({});   // key -> { words, text } | null (failed)
  useEffect(() => {
    if (!imgOpen) return;
    let live = true;
    for (const t of firstTargets) {
      if (t.key in firstVerses) continue;
      const { book_id: b, chapter: c, verse: v } = t.loc;
      Promise.all([apiTokens(b, c).catch(() => []), apiTransVerse(b, c, v).catch(() => null)]).then(([toks, tv]) => {
        if (!live) return;
        const words = (Array.isArray(toks) ? toks : []).filter(w => w.verse === v);
        setFirstVerses(m => ({ ...m, [t.key]: { words, text: tv?.text || '' } }));
      });
    }
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgOpen, firstTargets]);
  const backChoices = useMemo(() => {
    const out = [];
    for (const t of firstTargets) {
      const fv = firstVerses[t.key];
      if (!fv) continue;
      const snSet = new Set(t.sns.map(normSn));
      // the hit = the tokens carrying this number
      const hitOrds = new Set();
      for (const wb of fv.words) for (const st of (wb.sourceTokens || [])) if (snSet.has(normSn(st.strongs))) hitOrds.add(st.token_ordinal);
      const tokens = fv.words.map(wb => wordBlockToToken(wb, ord => hitOrds.has(ord), t.sns[0]));
      out.push({ key: t.key, short: t.short, label: t.label, sn: t.sns[0], ref: locLabel(t.loc), text: fv.text, tokens, isHitWord: englishHitTest(tokens) });
    }
    // nothing fetched (yet / offline): the first occurrence the page lists
    if (!out.length) for (const b of backVerses.filter(x => x && x.v).slice(0, 1)) {
      const v = b.v, hitSet = new Set(v.hit_ordinals || []);
      const tokens = (v.words || []).map(wb => wordBlockToToken(wb, ord => hitSet.has(ord), detail.sn));
      out.push({ key: b.key, short: b.short, label: b.label, sn: detail.sn, ref: locLabel(v), text: v.translation?.text || '', tokens, isHitWord: englishHitTest(tokens) });
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstTargets, firstVerses, backVerses, detail.sn]);
  // "This verse" (fieldy 2026-11-19: "generate a card for Gen 2:23 for Ayashah ... another tab with
  // 'this verse'"): the hit open on the page, whether or not it is a first usage.
  const thisVerse = useMemo(() => {
    const b = backVerses.find(x => x && x.key === 'here' && x.v) || backVerses.find(x => x && x.v);
    if (!b) return null;
    const v = b.v, hitSet = new Set(v.hit_ordinals || []);
    const tokens = (v.words || []).map(wb => wordBlockToToken(wb, ord => hitSet.has(ord), detail.sn));
    return { key: `this:${v.book_id}:${v.chapter}:${v.verse}`, short: 'This verse', label: 'Usage', sn: detail.sn,
             ref: locLabel(v), text: v.translation?.text || '', tokens, isHitWord: englishHitTest(tokens) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backVerses, detail.sn]);

  return (
    <section className="rc-card" aria-label="Root summary">
      <div className="rc-row rc-row-sn">
        <div className="rc-sn-head">
          <div>
            <div className="rc-label">Strong's number</div>
            <span className="rc-sn-big">{detail.sn}</span>
          </div>
          <button type="button" className="rc-img-btn" onClick={() => setImgOpen(true)} title="Save this card as a picture (front, back with the verse, or both)">⤓ Card image</button>
        </div>
      </div>
      <RootCardDialog open={imgOpen} onClose={() => setImgOpen(false)} summary={cardSummary} backChoices={backChoices} thisVerse={thisVerse} />
      <div className="rc-row">
        <div className="rc-label">Root</div>
        <div className="rc-glyphs" dangerouslySetInnerHTML={{ __html: rootGlyph }} />
      </div>
      <div className="rc-row">
        <div className="rc-label">Transliteration</div>
        <div className="rc-translit">
          {anatomy?.isCompound ? anatomy.translit : nameTranslit(detail.sn, root)}
          {anatomy?.isCompound && <span className="rc-compound-paleo" dir="rtl">{anatomy.paleo}</span>}
        </div>
      </div>
      {anatomy && (anatomy.parts.length > 0 || anatomy.meaning || isAdmin) && (
        <div className="rc-row">
          <div className="rc-label">Built from</div>
          <div className="rc-value rc-parts">
            {anatomy.parts.map((p, i) => (
              <span key={p.sn} className="rc-part">
                {i > 0 && <span className="rc-part-plus">+</span>}
                <b>{p.translit}</b>
                {(p.gloss || p.kjv) && <em className="rc-part-gloss">[{p.gloss || p.kjv}]</em>}
                <a href={`/roots?sn=${encodeURIComponent(p.sn)}`} className="rc-sn-chip" onClick={e => { e.preventDefault(); onPickSn(p.sn); }}>{p.sn}</a>
              </span>
            ))}
            {anatomy.meaning && <span className="rc-part-meaning">— "{anatomy.meaning}"</span>}
            {anatomy.strongs_def && <span className="rc-part-def">{anatomy.strongs_def}</span>}
            <AnatomyAdminEdit sn={detail.sn} anatomy={anatomy} onSaved={() => setAnatTick(t => t + 1)} />
          </div>
        </div>
      )}
      <div className="rc-row">
        <div className="rc-label">Definition</div>
        <div className="rc-value">
          {def.text
            ? <span className="rc-def-text">{def.text}</span>
            : <span className="rc-def-placeholder" title="Not yet in your lexicon/homographs — showing the root letters">{root}</span>}
          <RootAdminEdit root={root} sn={detail.sn} current={def.text} onSaved={setSavedDef} />
        </div>
      </div>
      <div className="rc-row">
        <div className="rc-label">Root first usage</div>
        <div className="rc-value">
          {first ? <Link to={verseHref(first)} className="rc-first-link">{locLabel(first)}</Link> : '—'}
          {/* The number that first usage is tagged with — a sibling's chip
              when it isn't the number on this page. */}
          {first?.sns?.length > 0 && (
            <span className="rc-first-sns">
              {first.sns.map(sn => sn === detail.sn
                ? <span key={sn} className="rc-sn-chip active">{sn}</span>
                : <a key={sn} href={`/roots?sn=${encodeURIComponent(sn)}`} className="rc-sn-chip"
                     onClick={e => { e.preventDefault(); onPickSn(sn); }}>{sn}</a>)}
            </span>
          )}
        </div>
      </div>
      {context && (
        <div className="rc-row">
          <div className="rc-label">This context</div>
          <div className="rc-value"><Link to={verseHref(context)} className="rc-first-link">{locLabel(context)}</Link></div>
        </div>
      )}
      <div className="rc-row">
        <div className="rc-label">
          Strong's #
          {homographs.length > 1 && <span className="rc-label-note"> — {homographs.length} numbers share these letters</span>}
        </div>
        {/* Every number filed under these letters, this page's own included
            and highlighted — each with its count, its own curated
            definition and its own first verse ("I want all the data from
            this screenshot still — just in the order of my current
            segments"). */}
        <ul className="rc-sn-list">
          {homographs.map(h => {
            const active = h.sn === detail.sn;
            return (
              <li key={h.sn} className={`rc-sn-row ${active ? 'active' : ''}`}>
                <a href={`/roots?sn=${encodeURIComponent(h.sn)}`} className="rc-sn-chip"
                   aria-current={active ? 'true' : undefined}
                   onClick={e => { e.preventDefault(); if (!active) onPickSn(h.sn); }}>{h.sn}</a>
                <span className="rc-sn-count">{(h.count || 0).toLocaleString()} occ.</span>
                <span className="rc-sn-def">
                  {h.definition?.text
                    ? <span className="rc-def-text">{h.definition.text}</span>
                    : <span className="rc-def-placeholder" title="Not yet in your lexicon/homographs — showing the root letters">{root}</span>}
                </span>
                {h.first && (
                  <span className="rc-sn-first">first <Link to={verseHref(h.first)} className="rc-first-link">{locLabel(h.first)}</Link></span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="rc-row">
        <div className="rc-label">Occurrences</div>
        <div className="rc-value">
          {(detail.total || 0).toLocaleString()} as {detail.sn}
          {detail.by_book?.length ? ` in ${detail.by_book.length} book${detail.by_book.length === 1 ? '' : 's'}` : ''}
          {detail.surfaces?.length ? ` · ${detail.surfaces.length} surface form${detail.surfaces.length === 1 ? '' : 's'}` : ''}
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Two-pane detail layout (matches the concordance): compact hit rail + scripture
// centerpiece. Self-contained so it doesn't fight Root.css's old stacked layout.
const R2_CSS = `
.root-main2{flex:1;min-width:0;display:flex;min-height:0;overflow:hidden;padding:0;}
.r2-detail{display:flex;flex:1;min-height:0;overflow:hidden;width:100%;}
.r2-side{width:340px;flex-shrink:0;display:flex;flex-direction:column;min-height:0;overflow:hidden;border-right:1px solid var(--border);}
.r2-head{padding:14px 16px;border-bottom:1px solid var(--border);}
.r2-fold{border-bottom:1px solid var(--border);}
.r2-fold>summary{cursor:pointer;padding:8px 16px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text3);user-select:none;display:flex;justify-content:space-between;align-items:center;gap:8px;}
.r2-fold[open]>summary{color:var(--gold);}
.r2-fold-body{max-height:26vh;overflow-y:auto;padding:6px 0 8px;}
.r2-hits-head{padding:8px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.r2-hits{flex:1;min-height:0;overflow-y:auto;}
.r2-hit{display:block;width:100%;text-align:left;padding:8px 16px;border:none;border-bottom:1px solid var(--border);border-left:3px solid transparent;background:transparent;color:inherit;cursor:pointer;font:inherit;}
.r2-hit:hover{background:var(--bg3);}
.r2-hit.active{background:var(--bg3);border-left-color:var(--gold);}
.r2-hit-ref{font-size:12px;font-weight:700;color:var(--text2);}
.r2-hit-tl{font-size:11px;color:var(--text3);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.r2-center{flex:1;min-width:0;overflow-y:auto;padding:24px 30px;}
.r2-btn{font-size:12px;padding:4px 11px;border-radius:8px;cursor:pointer;background:var(--bg3);border:1px solid var(--border2);color:var(--text2);text-decoration:none;display:inline-block;}
.r2-btn:hover{border-color:var(--border3);color:var(--text);}
.r2-btn:disabled{opacity:.45;cursor:default;}
.r2-bookbtn{display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:transparent;border:none;border-left:2px solid transparent;cursor:pointer;font:inherit;color:inherit;padding:5px 16px;}
.r2-bookbtn:hover{background:var(--bg3);}
.r2-bookbtn.active{background:var(--bg3);border-left-color:var(--gold);}
.r2-surf{display:inline-flex;align-items:baseline;gap:5px;padding:3px 8px;border-radius:8px;cursor:pointer;text-decoration:none;color:inherit;}
.r2-surf:hover{background:var(--bg3);}
.r2-verse{display:flex;flex-wrap:wrap;gap:20px 14px;align-items:flex-start;direction:rtl;}
/* Matched root/surface stands out in the centerpiece, in any language. */
.r2-center .word-block.hit-token{background:color-mix(in srgb, var(--gold) 14%, transparent);outline:2px solid var(--gold);outline-offset:3px;border-radius:8px;}
@media(max-width:980px){
  /* Mobile: collapse to ONE page scroll. Drop every nested scroll container
     (they trap the touch gesture so the verse below never gets reached) and
     order the verse centerpiece FIRST so the actual text shows immediately. */
  .root-page.root-page{height:auto;min-height:100vh;overflow:visible;}
  .root-main2{overflow:visible;height:auto;min-height:0;}
  .r2-detail{flex-direction:column;overflow:visible;height:auto;min-height:0;}
  .r2-center{order:1;flex:none;height:auto;overflow:visible;padding:18px;border-bottom:1px solid var(--border);}
  .r2-side{order:2;width:auto;border-right:none;overflow:visible;min-height:0;}
  .r2-hits{flex:none;max-height:none;overflow:visible;}
  .r2-fold-body{max-height:none;overflow:visible;}
}
`;

// ─────────────────────────────────────────────────────────────────────────────
// The query of a surface page: Strong's number + plain-letter form when the
// server named one (list rows, prev/next, a loaded surface), else the Paleo word.
function surfParams(s) {
  const sn = s.strongs || '';
  return s.form
    ? { ...(sn && { sn }), form: s.form }
    : { word: s.surface, ...(sn && { sn }) };
}

export default function Root({ mode = 'root' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { theme, toggle: toggleTheme } = useTheme();
  const { mode: paleoMode, toggle: togglePaleoMode } = usePaleoMode();
  useLocalStorageNumber('paleo-font-size', 30, '--paleo-size');
  useLocalStorageNumber('sub-font-size', 11, '--sub-size');
  const isMobile = useIsMobile(768);

  const viewerMode = mode === 'surface' ? 'surface' : 'root';
  const urlRoot = searchParams.get('root') || '';
  const urlWord = searchParams.get('word') || searchParams.get('surface') || '';
  const urlSN   = searchParams.get('sn') || '';
  // /surfaces?sn=H1&form=abay — the surface's transliteration in plain letters
  // (the server names it; see server.js surfForms). ?word=<paleo> still opens.
  const urlForm = searchParams.get('form') || '';
  // ?ref=bookId:chapter:verse — the verse the reader clicked a Strong's number
  // in (VersePage's word-by-word links set it). Names the card's "This context".
  const urlRef  = searchParams.get('ref') || '';
  const refLoc = useMemo(() => {
    const m = /^(\d+):(\d+):(\d+)$/.exec(urlRef);
    return m ? { book_id: +m[1], chapter: +m[2], verse: +m[3] } : null;
  }, [urlRef]);
  // The root page's address is ?sn=H### (2026-11-10). ?root=<paleo> still
  // opens the page (old links) and is replaced by the number once it loads.

  const [definitions, setDefinitions] = useState({});
  // Book slugs for the card's verse-page links (/genesis/1/2) — built from
  // the same /api/book-order list every reader builds them from.
  const [masterBooks, setMasterBooks] = useState([]);
  useEffect(() => { apiBookOrder().then(b => setMasterBooks(b || [])).catch(() => setMasterBooks([])); }, []);
  const { idToSlug } = useMemo(
    () => buildBookSlugs((masterBooks || []).map(mb => ({ id: mb.id ?? mb.book_id ?? mb.canon_id, name: mb.name }))),
    [masterBooks]
  );
  useEffect(() => { apiDefinitions().then(setDefinitions).catch(() => setDefinitions({})); }, []);

  // ── Sidebar list (all roots OR all surfaces) ───────────────────────────────
  const [allList, setAllList] = useState([]);   // [{root,count,strongs_label,len}] or [{surface,strongs,root,count}]
  const [listLoaded, setListLoaded] = useState(false);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (viewerMode === 'surface') {
          // Surface list can be 24k entries — fetch a generous initial slice.
          // The filter applies client-side for instant feedback; if user
          // searches for something not in the initial slice, we re-fetch
          // with q= (see filter effect below).
          const d = await apiSurfaceList({ limit: 1000 });
          if (!cancelled) setAllList(d.surfaces || []);
        } else {
          const d = await apiRootList();
          if (!cancelled) setAllList(d.roots || []);
        }
      } catch (e) {
        console.error('list load failed:', e);
      } finally {
        if (!cancelled) setListLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [viewerMode]);

  // Surface mode: when filter text doesn't match anything locally, re-fetch
  // server-side so deep searches work even with a paginated initial slice.
  useEffect(() => {
    if (viewerMode !== 'surface' || !filterText || !listLoaded) return;
    const localMatch = allList.some(s => s.surface.includes(filterText));
    if (localMatch) return;
    let cancelled = false;
    (async () => {
      try {
        const d = await apiSurfaceList({ q: filterText, limit: 200 });
        if (!cancelled && d.surfaces?.length) setAllList(d.surfaces);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [filterText, viewerMode, allList, listLoaded]);

  // Bug fix (2026-08-15): this only ever matched the raw paleo/Hebrew string
  // (r.root / s.surface) or the Strong's label — but the sidebar itself
  // displays the TRANSLITERATED Latin form (si-tl, e.g. "Abadan") right next
  // to the paleo glyphs (si-paleo), and that's what a reader naturally types
  // into "Filter roots…"/"Filter surfaces…". Typing "abad" (or any Latin
  // text at all) could never match anything, since it was compared against
  // non-Latin script. Now checks the transliteration too, case-insensitively.
  const filteredList = useMemo(() => {
    if (!filterText) return allList;
    const f = filterText.trim();
    const fLower = f.toLowerCase();
    if (viewerMode === 'surface') {
      return allList.filter(s =>
        s.surface.includes(f) ||
        translit(s.surface).toLowerCase().includes(fLower) ||
        (s.strongs || '').includes(f.toUpperCase())
      );
    }
    return allList.filter(r =>
      r.root.includes(f) ||
      translit(r.root).toLowerCase().includes(fLower) ||
      nameTranslit(r.sn, r.root).toLowerCase().replace(/-/g, '').includes(fLower.replace(/-/g, '')) ||
      (r.strongs_label || '').toUpperCase().includes(f.toUpperCase())
    );
  }, [allList, filterText, viewerMode]);

  // ── Active entry detail (single root or single surface) ────────────────────
  const [detail, setDetail] = useState(null);
  const [detailErr, setDetailErr] = useState(null);
  const [activeBook, setActiveBook] = useState(null);

  // Resolve URL → detail fetch
  useEffect(() => {
    let cancelled = false;
    setDetailErr(null);
    setActiveBook(null);

    (async () => {
      try {
        if (viewerMode === 'surface') {
          let word = urlWord;
          // If user landed without a surface, redirect to the first one
          if (!word && !urlForm && allList.length) {
            setSearchParams(surfParams(allList[0]), { replace: true });
            return;
          }
          if (!word && !urlForm) return;  // wait for list to load
          try {
            const d = await apiSurfaceDetail(word, urlSN, urlForm);
            if (cancelled) return;
            // Opened by Paleo letters (an old link, a word clicked in a verse):
            // the address becomes the number + plain-letter form.
            if (word && d.form) {
              setSearchParams(surfParams(d), { replace: true });
              return;
            }
            setDetail({ kind: 'surface', ...d });
          } catch (err) {
            // Server may have hinted that this string is actually a root —
            // gracefully redirect instead of showing a hard error. The
            // server sets `suggestion: 'root'` + `redirect_to: '/roots?...'`
            // when SURFACE_INFO misses but ROOTS_LIST has the same paleo.
            if (err.body?.suggestion === 'root' && err.body?.root) {
              if (!cancelled) {
                window.location.replace(err.body.redirect_to);
              }
              return;
            }
            throw err;
          }
        } else {
          // Root identity is the Strong's number (exact, BibleHub-style). ?sn=
          // routes straight to that root; ?root=<paleo> is a legacy fallback.
          if (urlSN) {
            const d = await apiRootDetail({ sn: urlSN });
            if (!cancelled) setDetail({ kind: 'root', ...d });
            return;
          }
          if (urlRoot) {
            const d = await apiRootDetail({ root: urlRoot });
            if (cancelled) return;
            // The address a visitor sees is the Strong's number, never Paleo
            // letters nobody can type: swap ?root=<letters> for ?sn=H###.
            // The effect re-runs on the new URL and loads by number.
            if (d && d.sn) {
              setSearchParams(urlRef ? { sn: d.sn, ref: urlRef } : { sn: d.sn }, { replace: true });
              return;
            }
            setDetail({ kind: 'root', ...d });
            return;
          }
          // No params → redirect to the first root alphabetically.
          if (allList.length) {
            const first = allList[0];
            setSearchParams({ sn: first.sn }, { replace: true });
            return;
          }
        }
      } catch (e) {
        if (!cancelled) setDetailErr(e.message || String(e));
      }
    })();
    return () => { cancelled = true; };
  }, [viewerMode, urlRoot, urlWord, urlForm, urlSN, urlRef, allList, setSearchParams]);

  // ── Verses pagination ──────────────────────────────────────────────────────
  const [verses, setVerses]   = useState([]);
  const [vTotal, setVTotal]   = useState(0);
  const [vOffset, setVOffset] = useState(0);
  const [vLoading, setVLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [sel, setSel] = useState(0);   // selected verse index for the centerpiece
  // the card image's back: the first occurrence listed and, when another is open, that verse
  const cardBackVerses = useMemo(() => {
    const out = [];
    const v0 = verses[0], vs = verses[sel];
    const fs = detail?.first_by_sn;
    const isFirst = v => !!(v && fs && v.book_id === fs.book_id && v.chapter === fs.chapter && v.verse === fs.verse);
    if (v0) out.push({ key: 'first', v: v0, short: isFirst(v0) || !fs ? 'First usage' : 'First listed', label: isFirst(v0) || !fs ? 'First usage' : 'Usage' });
    if (vs && vs !== v0) out.push({ key: 'here', v: vs, short: 'The verse open now', label: 'Usage' });
    return out;
  }, [verses, sel, detail]);

  const verseSeq = useRef(0);       // guards against out-of-order verse pages
  const loadVerses = useCallback(async (reset) => {
    if (!detail) return;
    // Only the newest request may write. Click one root, then another before the
    // first responds, and the two are in flight together with no ordering
    // guarantee — a slow earlier one landing last would list the PREVIOUS root's
    // verses under the current root's heading. The "load more" path makes it
    // worse: it APPENDS, so a stale page grafts one root's verses onto another's.
    const seq = ++verseSeq.current;
    const stale = () => seq !== verseSeq.current;

    const off = reset ? 0 : vOffset;
    setVLoading(true);
    try {
      let d;
      if (detail.kind === 'surface') {
        d = await apiSurfaceExplorerVerses({
          word: detail.surface,
          book: activeBook ?? undefined,
          offset: off,
          limit: 25,
        });
      } else {
        d = await apiRootVerses({
          sn: detail.sn,
          book: activeBook ?? undefined,
          offset: off,
          limit: 25,
        });
      }
      if (stale()) return;
      const incoming = d.verses || [];
      setVTotal(d.total || 0);
      setHasMore(!!d.hasMore);
      setVOffset(off + incoming.length);
      // Show/link the English display numbers; keep the BHS ones for reference.
      const shown = incoming.map(v => (v.display_chapter == null ? v
        : { ...v, bhs_chapter: v.chapter, bhs_verse: v.verse, chapter: v.display_chapter, verse: v.display_verse }));
      setVerses(prev => reset ? shown : [...prev, ...shown]);
    } catch (e) {
      if (!stale()) console.error('verses load failed:', e);
    } finally {
      // Only the newest request owns the spinner; a stale one finishing must not
      // clear it while the current request is still running.
      if (!stale()) setVLoading(false);
    }
  }, [detail, vOffset, activeBook]);

  // Reset + reload whenever detail or active book changes
  useEffect(() => {
    if (detail) { setSel(0); loadVerses(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, activeBook]);

  // ── Mobile sidebar (off-canvas drawer) ─────────────────────────────────────
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // ── Desktop sidebar (collapsible column, remembered across visits) ─────────
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('root-sidebar-collapsed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('root-sidebar-collapsed', sidebarCollapsed ? '1' : '0'); } catch { /* ignore */ }
  }, [sidebarCollapsed]);
  const sidebarScrollRef = useRef(null);

  // Scroll selected item into view when detail changes
  useEffect(() => {
    if (!detail || !sidebarScrollRef.current) return;
    const sel = sidebarScrollRef.current.querySelector('.sidebar-item.active');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }, [detail]);

  // ── Navigation helpers ─────────────────────────────────────────────────────
  const goPrev = () => {
    if (!detail) return;
    if (detail.kind === 'surface' && detail.prev) {
      setSearchParams(surfParams(detail.prev));
    } else if (detail.kind === 'root' && detail.prev) {
      setSearchParams({ sn: detail.prev.sn });
    }
  };
  const goNext = () => {
    if (!detail) return;
    if (detail.kind === 'surface' && detail.next) {
      setSearchParams(surfParams(detail.next));
    } else if (detail.kind === 'root' && detail.next) {
      setSearchParams({ sn: detail.next.sn });
    }
  };
  // Left/Right arrow keys + touch swipe move between adjacent roots/surfaces,
  // same prev/next relationship as the ◄ ► buttons above. Off while the
  // mobile drawer is open (a swipe there should work the drawer, not the
  // page underneath) or while the filter input has focus (useSwipeNav
  // already guards typing elements for the keyboard half of this).
  // no swipe (fieldy 2026-12-17: "strictly the next and previous buttons" on mobile); arrow keys stay
  useSwipeNav(goPrev, goNext, { enabled: !sidebarOpen, touch: false });

  // Build href for a list item — separate Surface mode (preserves SN) from Root mode
  const itemHref = (item) => {
    if (viewerMode === 'surface') {
      return `/surfaces?${new URLSearchParams(surfParams(item))}`;
    }
    return `/roots?sn=${encodeURIComponent(item.sn)}`;
  };

  const bookMax = Math.max(1, ...(detail?.by_book || []).map(b => b.occ));
  const headerTitle = detail
    ? (detail.kind === 'root'
        ? `${nameTranslit(detail.sn, detail.root)} — ${(detail.total || 0).toLocaleString()} occurrences`
        : `${translit(detail.surface)} — ${(detail.total || 0).toLocaleString()} occurrences`)
    : (detailErr ? 'Error' : 'Loading…');

  // Real per-entry browser-tab title + <meta description> (2026-08-15 —
  // see hooks/usePageTitle.js): "<Strong's#>: <transliteration> (<paleo>) :
  // <gloss> | BLD Bible", e.g. "H1: Ab (𐤀𐤁) : father | BLD Bible" — falls
  // back to a generic "Root/Surface Explorer | BLD Bible" while `detail`
  // hasn't loaded yet (or on error), same as every other page's fallback.
  const occursText = (n) => `${(n || 0).toLocaleString()} time${n === 1 ? '' : 's'}`;
  const entryDetailText = detail && (
    detail.kind === 'root'
      ? `${detail.sn ? `${detail.sn}: ` : ''}${nameTranslit(detail.sn, detail.root)} (${detail.root}) : ${detail.lexicon || `${occursText(detail.total)} in Scripture`}`
      : `${detail.strongs ? `${detail.strongs}: ` : ''}${translit(detail.surface)} (${detail.surface}) : surface of ${nameTranslit(detail.strongs, detail.root)}`
  );
  const pageDescription = detail && (
    detail.kind === 'root'
      ? `${nameTranslit(detail.sn, detail.root)} (Strong's ${detail.sn})${detail.lexicon ? ` — ${detail.lexicon}` : ''}. Occurs ${occursText(detail.total)} in Scripture. Paleo-Hebrew root explorer with verse-by-verse occurrences.`
      : `${translit(detail.surface)}${detail.strongs ? ` — Strong's ${detail.strongs}` : ''}, a surface form of the root ${nameTranslit(detail.strongs, detail.root)}. Occurs ${occursText(detail.total)} in Scripture.`
  );
  usePageTitle(
    pageTitle(entryDetailText || (viewerMode === 'surface' ? 'Surface Explorer' : 'Root Explorer')),
    pageDescription
  );

  return (
    <div className="root-page">
      <header className="root-topbar">
        <div className="root-topbar-row1">
          <Link to="/landing" className="logo-btn">𐤀𐤁</Link>
          <button
            className="icon-btn"
            onClick={() => isMobile ? setSidebarOpen(o => !o) : setSidebarCollapsed(c => !c)}
            aria-label={isMobile ? 'Toggle sidebar' : (sidebarCollapsed ? 'Show root list' : 'Hide root list')}
            aria-pressed={isMobile ? sidebarOpen : sidebarCollapsed}
          >☰</button>
          <div className="nav-divider" />
          {detail?.kind === 'root' && (detail.strongs || []).length > 0 && (
            <span className="root-top-sn">{(detail.strongs || []).join(', ')}</span>
          )}
          {detail?.kind === 'surface' && detail.strongs && (
            <span className="root-top-sn">{detail.strongs}</span>
          )}
          <span className="root-top-title">{headerTitle}</span>
        </div>
        <div className="root-topbar-row2">
          <Link to="/cheatsheet" className="icon-btn" style={{ fontSize: 11, width: 'auto', padding: '5px 10px' }}>📋</Link>
          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme">{theme === 'dark' ? '☀' : '☾'}</button>
          <button className={`dp-pill ${paleoMode === 'mobile' ? 'active' : ''}`} onClick={togglePaleoMode} style={{ minHeight: 34 }}>
            {paleoMode === 'mobile' ? '📱' : '🖥'}
          </button>
        </div>
      </header>

      {/* Prev/Next navigation bar — like BibleHub's */}
      <div className="root-alpha-nav">
        <button
          className={`alpha-btn ${detail?.prev ? '' : 'disabled'}`}
          onClick={goPrev}
          disabled={!detail?.prev}
        >
          ◄ <span className="nav-paleo">
            {detail?.kind === 'surface' ? (detail.prev?.surface || '') : (detail?.prev?.root || '')}
          </span>
          <span className="nav-tl">
            {detail?.kind === 'surface'
              ? (detail.prev ? translit(detail.prev.surface) : '')
              : (detail?.prev ? nameTranslit(detail.prev.sn, detail.prev.root) : '')}
          </span>
        </button>
        <span className="alpha-pos">
          {viewerMode === 'surface' ? 'surfaces (each Strongs is its own entry)' : 'roots, Hebrew-alphabetical'}
        </span>
        <button
          className={`alpha-btn ${detail?.next ? '' : 'disabled'}`}
          onClick={goNext}
          disabled={!detail?.next}
        >
          <span className="nav-paleo">
            {detail?.kind === 'surface' ? (detail.next?.surface || '') : (detail?.next?.root || '')}
          </span>
          <span className="nav-tl">
            {detail?.kind === 'surface'
              ? (detail.next ? translit(detail.next.surface) : '')
              : (detail?.next ? nameTranslit(detail.next.sn, detail.next.root) : '')}
          </span> ►
        </button>
      </div>

      {detailErr && <div className="root-err">⚠ {detailErr}</div>}

      <div className={`root-body ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        {/* Sidebar: list of all roots/surfaces with filter */}
        <aside className={`root-sidebar ${sidebarOpen ? 'mobile-open' : ''}`}>
          <div className="sidebar-controls">
            <div className="root-view-toggle">
              <Link className={`rv-btn ${viewerMode === 'root' ? 'active' : ''}`} to="/roots">Roots</Link>
              <Link className={`rv-btn ${viewerMode === 'surface' ? 'active' : ''}`} to="/surfaces">Surfaces</Link>
            </div>
            <input
              className="sidebar-filter"
              placeholder={viewerMode === 'surface' ? 'Filter surfaces…' : 'Filter roots…'}
              value={filterText}
              onChange={e => setFilterText(e.target.value)}
            />
            <div className="sidebar-count">
              {listLoaded ? `${filteredList.length.toLocaleString()} entries` : 'loading…'}
            </div>
          </div>

          <div className="sidebar-scroll" ref={sidebarScrollRef}>
            {viewerMode === 'root' ? (
              filteredList.slice(0, 500).map(r => (
                <a
                  key={r.sn}
                  href={itemHref(r)}
                  className={`sidebar-item ${detail?.kind === 'root' && detail.sn === r.sn ? 'active' : ''}`}
                  onClick={(e) => { e.preventDefault(); setSearchParams({ sn: r.sn }); if (isMobile) setSidebarOpen(false); }}
                >
                  <span className="si-paleo">{r.root}</span>
                  <span className="si-tl">{nameTranslit(r.sn, r.root)}</span>
                  <span className="si-sn">{r.sn}</span>
                  <span className="si-count">{r.count.toLocaleString()}</span>
                </a>
              ))
            ) : (
              filteredList.slice(0, 500).map(s => (
                <a
                  key={`${s.surface}_${s.strongs}`}
                  href={itemHref(s)}
                  className={`sidebar-item ${detail?.kind === 'surface' && detail.surface === s.surface && (detail.strongs || '') === (s.strongs || '') ? 'active' : ''}`}
                  onClick={(e) => { e.preventDefault(); setSearchParams(surfParams(s)); if (isMobile) setSidebarOpen(false); }}
                >
                  <span className="si-paleo">{s.surface}</span>
                  <span className="si-tl">{translit(s.surface)}</span>
                  <span className="si-sn">{s.strongs}</span>
                  <span className="si-count">{s.count.toLocaleString()}</span>
                </a>
              ))
            )}
            {filteredList.length > 500 && (
              <div className="sidebar-truncated">… {(filteredList.length - 500).toLocaleString()} more (filter to narrow)</div>
            )}
          </div>
        </aside>
        {sidebarOpen && <div className="root-mob-overlay" onClick={() => setSidebarOpen(false)} />}

        {/* Main: concordance-style two-pane — detail rail + scripture centerpiece */}
        <main className="root-verses root-main2">
          <style>{R2_CSS}</style>
          {!detail ? (
            <div className="root-state-msg" style={{ margin: 'auto' }}><span className="spin">◌</span> Loading…</div>
          ) : (
            <div className="r2-detail">
              {/* RAIL: header + gloss + surface forms + by-book + compact hit list */}
              <aside className="r2-side">
                <div className="r2-head">
                  <div className="rd-paleo" style={{ fontSize: 34 }}>
                    {detail.kind === 'root' ? detail.root : detail.surface}
                  </div>
                  <div className="rd-tl" style={{ marginTop: 2 }}>
                    {detail.kind === 'root' ? nameTranslit(detail.sn, detail.root) : translit(detail.surface)}
                  </div>
                  <div className="rd-sns" style={{ marginTop: 2 }}>
                    {detail.kind === 'root' ? (detail.strongs || []).join(', ') : detail.strongs}
                  </div>
                  {(() => {
                    const def  = detail.kind === 'root'
                      ? (detail.lexicon || definitions[detail.root])
                      : (definitions[detail.surface] || definitions[detail.root]);
                    const form = detail.kind === 'root' ? detail.root : detail.surface;
                    // No gloss yet → repeat the form in brackets (Hebrew-reader style)
                    // so it's clear there's no definition rather than showing a dash.
                    return def
                      ? <div className="rd-def" style={{ marginTop: 6 }}>{def}</div>
                      : <div className="rd-def" style={{ marginTop: 6, opacity: 0.6 }} title="No gloss in your lexicon yet — showing the form">[{form}]</div>;
                  })()}
                  {detail.kind === 'surface' && detail.root && (
                    <div className="rd-root-link" style={{ marginTop: 6 }}>
                      Root: <Link to={detail.strongs ? `/roots?sn=${encodeURIComponent(detail.strongs)}` : `/roots?root=${encodeURIComponent(detail.root)}`}>{detail.root} ({nameTranslit(detail.strongs, detail.root)})</Link>
                    </div>
                  )}
                </div>

                {/* Surface forms list removed (fieldy 2026-10-31: "i never use it, the books and verses are more important") */}

                {detail.by_book && detail.by_book.length > 0 && (
                  <details className="r2-fold" open>
                    <summary><span>By book — tap to filter</span><span>{detail.by_book.length}</span></summary>
                    <div className="r2-fold-body">
                      {detail.by_book.map(b => (
                        <button key={b.book_id} type="button"
                                className={`r2-bookbtn ${activeBook === b.book_id ? 'active' : ''}`}
                                onClick={() => setActiveBook(activeBook === b.book_id ? null : b.book_id)}
                                title={`Show only ${b.name}`}>
                          <span className="book-name" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span>
                          <span className="book-bar" style={{ width: `${Math.max(6, Math.round(b.occ / bookMax * 90))}px` }} />
                          <span className="book-n">{b.occ.toLocaleString()}</span>
                        </button>
                      ))}
                    </div>
                  </details>
                )}

                <div className="r2-hits-head">
                  <span className="root-result-count">
                    {verses.length.toLocaleString()} of {vTotal.toLocaleString()} hit{vTotal !== 1 ? 's' : ''}
                    {activeBook && detail.by_book && <> · {detail.by_book.find(b => b.book_id === activeBook)?.name || `Book ${activeBook}`}</>}
                  </span>
                  {activeBook && <button className="r2-btn" onClick={() => setActiveBook(null)}>✕ all</button>}
                </div>

                <div className="r2-hits">
                  {vLoading && verses.length === 0 && <div className="root-state-msg"><span className="spin">◌</span> Loading…</div>}
                  {!vLoading && verses.length === 0 && !detailErr && <div className="root-state-msg">No occurrences found.</div>}
                  {verses.map((v, i) => (
                    <button key={`${v.book_id}-${v.chapter}-${v.verse}-${i}`} type="button"
                            className={`r2-hit ${i === sel ? 'active' : ''}`} onClick={() => setSel(i)}>
                      <div className="r2-hit-ref">{chapterName(v.book_name || BOOK_NAMES[v.book_id]) || `Book ${v.book_id}`} {v.chapter}:{v.verse}</div>
                      {v.translation && v.translation.text && <NovelText as="div" className="r2-hit-tl" text={v.translation.text} />}
                    </button>
                  ))}
                  {hasMore && (
                    <button className="r2-btn" disabled={vLoading} onClick={() => loadVerses(false)} style={{ margin: '12px auto', display: 'block' }}>
                      {vLoading ? 'Loading…' : `Load more — ${verses.length} of ${vTotal}`}
                    </button>
                  )}
                </div>
              </aside>

              {/* CENTERPIECE: selected verse as readable scripture, hit accented */}
              <section className="r2-center">
                {detail.kind === 'root' && (
                  <RootCard detail={detail} idToSlug={idToSlug}
                            context={refLoc || verses[sel] || null}
                            backVerses={cardBackVerses}
                            onPickSn={sn => setSearchParams(refLoc ? { sn, ref: urlRef } : { sn })} />
                )}
                {(() => {
                  const cur = verses[sel] || null;
                  if (!cur) return <div style={{ color: 'var(--text3)', fontSize: 15, paddingTop: 30 }}>{verses.length ? 'Select a hit to read it here.' : 'No occurrences to show.'}</div>;
                  const hitSet = new Set(cur.hit_ordinals || []);
                  const tokens = (cur.words || []).map(wb => wordBlockToToken(wb, ord => hitSet.has(ord), detail.kind === 'root' ? detail.sn : ''));
                  const engHit = englishHitTest(tokens);
                  // the Detailed Verse page (fieldy, 2026-12-10: "make this link to the detailed verse instead of the reader")
                  const readerHref = `/${bookToParam(cur.book_id, idToSlug)}/${cur.chapter}/${cur.verse}`;
                  const atEnd = sel >= verses.length - 1;
                  return (
                    <>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
                        <h2 style={{ margin: 0, color: 'var(--gold)', fontSize: 22 }}>
                          {chapterName(cur.book_name || BOOK_NAMES[cur.book_id]) || `Book ${cur.book_id}`} {cur.chapter}:{cur.verse}
                        </h2>
                        <Link to={readerHref} className="r2-btn" style={{ marginLeft: 'auto' }}>open verse ↗</Link>
                      </div>
                      {cur.translation && cur.translation.text && (
                        <NovelText as="div" className="verse-translation" style={{ marginBottom: 16, color: 'var(--text2)' }} text={cur.translation.text} highlight={engHit} />
                      )}
                      <div className="r2-verse">
                        {tokens.length
                          ? tokens.map((t, i) => <RootWordBlock key={i} token={t} isHit={t.isHit} />)
                          : <div style={{ color: 'var(--text3)' }}>No token breakdown for this verse. <Link to={readerHref} style={{ color: 'var(--teal)' }}>Open the verse ↗</Link></div>}
                      </div>
                      {/* Owner only (renders nothing for readers): the public-domain English versions of this verse,
                          same panel as Translation Studio's (fieldy 2026-11-18). */}
                      <div style={{ marginTop: 22 }}>
                        <CompareVersions book={cur.book_id} chapter={cur.chapter} verse={cur.verse} />
                      </div>
                      <div style={{ display: 'flex', gap: 10, marginTop: 28 }}>
                        <button type="button" className="r2-btn" disabled={sel <= 0} onClick={() => setSel(s => Math.max(0, s - 1))}>← previous hit</button>
                        <button type="button" className="r2-btn" disabled={atEnd && !hasMore}
                                onClick={() => { if (!atEnd) setSel(s => s + 1); else if (hasMore) loadVerses(false); }}>
                          next hit →
                        </button>
                      </div>
                    </>
                  );
                })()}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

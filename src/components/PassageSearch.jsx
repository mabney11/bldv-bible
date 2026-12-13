// PassageSearch — the Reader / Detailed Verse search box (fieldy, 2026-12-10): "search for specific verses (John 3:16),
// groups of verses (John 1:1-10, Acts 1:3-4), words ('prostitute', 'virgin', 'banathawalah')".
// One verse → goes straight there. A chapter / a book name → opens it. Anything else → a results panel under the box:
// the verses with their reading text (the searched word lit), each opening that verse.
// Server: GET /api/reader/search (server.js), verse numbers are the site's.
import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { apiReaderSearch } from '../lib/api.js';
import { chapterName } from '../lib/bookName.js';
import NovelText from './NovelText.jsx';
import './PassageSearch.css';
import { CloseLabel, RemoveMark } from './CloseRemove.jsx';
// the verses found, as "[1] …" text or one picture, BLD or common English (fieldy, 2026-12-13)
import PassageExportDialog from './PassageExportDialog.jsx';
import { refSections, readEdition } from '../lib/edition.js';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// the reading text with the searched word lit — inside a "root (gloss)" pair the whole pair lights (NovelText markRe)
function Hit({ text, q }) {
  const re = q ? new RegExp(esc(q), 'gi') : null;
  return <NovelText text={text} markRe={re} />;
}

export default function PassageSearch({ goVerse, goChapter, verseHref, chapterHref, rangeHref, placeholder }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);       // last response
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const [exportRefs, setExportRefs] = useState(null);   // the results handed to the text / image dialog
  const exportLoad = useCallback(ed => {
    const names = new Map((exportRefs || []).map(v => [v.book_id, chapterName(v.book_name)]));
    return refSections(exportRefs || [], ed, id => names.get(id) || '');
  }, [exportRefs]);
  const exportTitle = (() => {
    const r = exportRefs || [];
    if (!r.length) return '';
    const first = `${chapterName(r[0].book_name)} ${r[0].chapter}:${r[0].verse}`;
    return r.length === 1 ? first : `${first} and ${r.length - 1} more`;
  })();
  const exportBtn = list => (list?.length ? (
    <button type="button" className="ps-export" onClick={() => { setExportRefs(list.slice()); setOpen(false); setMobileOpen(false); }}
            title="Copy these verses as text, or save them as one picture">Text / image</button>
  ) : null);

  useEffect(() => {
    if (!open && !mobileOpen) return;
    const onDown = e => { if (rootRef.current && !rootRef.current.contains(e.target)) { setOpen(false); setMobileOpen(false); } };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); setMobileOpen(false); inputRef.current?.blur(); } };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey, true); };
  }, [open, mobileOpen]);

  const run = async (offset = 0) => {
    const query = q.trim();
    if (!query) return;
    setBusy(true); setErr('');
    try {
      const r = await apiReaderSearch(query, offset);
      if (r.kind === 'refs') {
        if (r.results.length === 1 && !r.chapters?.length) {           // one verse: go there
          const v = r.results[0];
          setOpen(false); setMobileOpen(false); setRes(null);
          goVerse(v.book_id, v.chapter, v.verse);
          return;
        }
        if (!r.results.length && r.chapters?.length === 1) {           // one chapter / a book's name
          const c = r.chapters[0];
          setOpen(false); setMobileOpen(false); setRes(null);
          goChapter(c.book_id, c.chapter);
          return;
        }
      }
      setRes(prev => (offset && prev && prev.kind === 'words') ? { ...r, results: [...prev.results, ...r.results] } : r);
      setOpen(true);
    } catch (e) {
      setErr('Search failed — try again.'); setOpen(true); setRes(null);
    } finally { setBusy(false); }
  };

  const close = () => { setOpen(false); setMobileOpen(false); };
  const label = v => `${chapterName(v.book_name)} ${v.chapter}:${v.verse}`;
  // the reference results as runs: one heading + "read in the reader" per run of verses in one chapter
  const runs = [];
  if (res && res.kind === 'refs') {
    for (const v of res.results) {
      const last = runs[runs.length - 1];
      if (last && last.book_id === v.book_id && last.chapter === v.chapter && last.to + 1 === v.verse) { last.to = v.verse; last.list.push(v); }
      else runs.push({ book_id: v.book_id, book_name: v.book_name, chapter: v.chapter, from: v.verse, to: v.verse, list: [v] });
    }
  }

  return (
    <div className={`ps-root ${mobileOpen ? 'ps-mobile-open' : ''}`} ref={rootRef}>
      {/* phones: the box folds to a magnifier button (fieldy 2026-12-11: "the chaqar can be the search icon on mobile");
          the open box goes with "𐤉𐤋𐤊 (Go)" in an arrow, fieldy 2026-12-11) */}
      <button type="button" className="rd-bar-btn ps-icon" aria-label="Search" title="Search verses or words"
              onClick={() => { setMobileOpen(o => !o); setTimeout(() => inputRef.current?.focus(), 0); }}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" /><line x1="15.5" y1="15.5" x2="21" y2="21" /></svg></button>
      <form className="ps-form" role="search" onSubmit={e => { e.preventDefault(); run(0); }}>
        <input ref={inputRef} className="ps-input" type="search" value={q} enterKeyHint="search"
               placeholder={placeholder || 'John 3:16, Acts 1:3-4, or a word'}
               aria-label="Search for a verse, verses, or a word"
               onChange={e => setQ(e.target.value)}
               onFocus={() => { if (res) setOpen(true); }} />
        {/* "𐤉𐤋𐤊 (Go)" in an arrow pointing right (fieldy 2026-12-11; was "𐤇𐤒𐤓 (Search)" on a gold button) */}
        <button type="submit" className="ps-go" disabled={busy} title="Search verses or words" aria-label="Go">
          <span className="ps-go-paleo" dir="rtl" lang="phn">𐤉𐤋𐤊</span><span className="ps-go-en">(Go)</span>{busy ? <span className="ps-busy" aria-hidden="true" /> : <span className="ps-go-arrow" aria-hidden="true">→</span>}
        </button>
      </form>

      {open && (
        <div className="ps-panel" role="dialog" aria-label="Search results">
          {err ? <div className="ps-note">{err}</div> : !res ? null : res.kind === 'refs' ? (
            <>
              <div className="ps-head">
                <span>{res.results.length ? `${res.results.length} verse${res.results.length === 1 ? '' : 's'}` : 'No verses found'}</span>
                {exportBtn(res.results)}
                <button type="button" className="ps-x x-close-btn" onClick={close} aria-label="Close"><CloseLabel /></button>
              </div>
              {res.chapters?.map(c => (
                <button type="button" key={`c${c.book_id}-${c.chapter}`} className="ps-chapter" onClick={() => { close(); goChapter(c.book_id, c.chapter); }}>
                  {chapterName(c.book_name)} {c.chapter} <span className="ps-dim">— {c.verses} verses, open the chapter →</span>
                </button>
              ))}
              {runs.map((r, i) => (
                <div key={i} className="ps-run">
                  <div className="ps-run-head">
                    <span>{chapterName(r.book_name)} {r.chapter}:{r.from}{r.to !== r.from ? `–${r.to}` : ''}</span>
                    {rangeHref && <Link className="ps-run-open" to={rangeHref(r.book_id, r.chapter, r.from, r.to)} onClick={close}>read in the reader →</Link>}
                  </div>
                  {r.list.map(v => (
                    <Link key={v.verse} className="ps-item" to={verseHref(v.book_id, v.chapter, v.verse)} onClick={close}>
                      <span className="ps-num">{v.verse}</span>
                      <span className="ps-text">{v.text ? <NovelText text={v.text} /> : <span className="ps-dim">No English yet.</span>}</span>
                    </Link>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <>
              <div className="ps-head">
                <span>{res.total ? `${res.total.toLocaleString()} verse${res.total === 1 ? '' : 's'} with “${res.q}”` : `No verse has “${res.q}”`}</span>
                {exportBtn(res.results)}
                <button type="button" className="ps-x x-close-btn" onClick={close} aria-label="Close"><CloseLabel /></button>
              </div>
              {res.books?.length > 1 && (
                <div className="ps-books">{res.books.slice(0, 40).map(b => (
                  <span key={b.book_id} className="ps-bookchip">{b.book_name} <b>{b.n}</b></span>
                ))}</div>
              )}
              {res.results.map(v => (
                <Link key={`${v.book_id}-${v.chapter}-${v.verse}`} className="ps-item" to={verseHref(v.book_id, v.chapter, v.verse)} onClick={close}>
                  <span className="ps-ref">{label(v)}</span>
                  <span className="ps-text"><Hit text={v.text} q={res.q} /></span>
                </Link>
              ))}
              {res.hasMore && (
                <button type="button" className="ps-more" disabled={busy} onClick={() => run(res.results.length)}>
                  {busy ? 'Loading…' : `Show more — ${res.results.length} of ${res.total.toLocaleString()}`}
                </button>
              )}
              <Link className="ps-deep" to={`/search?q=${encodeURIComponent(res.q)}`} onClick={close}>Search the Hebrew and other languages →</Link>
            </>
          )}
        </div>
      )}
      <PassageExportDialog open={!!exportRefs} onClose={() => setExportRefs(null)} rootTokens
                           title={exportTitle} heading={null} load={exportLoad} edition={readEdition()} />
    </div>
  );
}

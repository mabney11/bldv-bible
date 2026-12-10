// PassagePicker — the Reader / Detailed Verse top bar's three pulldowns: Book ▾  Chapter ▾  Verse ▾
// (fieldy, 2026-12-10: "instead of having the book, chapter, verse under the same menu, lets have the books under its
// own pulldown and when I select it, it navigates to the first chapter of the book … a separate chapter pulldown and a
// separate verse pulldown"). Each opens its own small panel under its button; Escape or a click outside closes it.
import { useEffect, useMemo, useRef, useState } from 'react';
import './PassagePicker.css';

export default function PassagePicker({
  books = [],            // [{ id, name }] in reading order
  bookId, chapter, verse,
  bookLabel = '',
  chapters = [],         // chapter numbers of the current book
  sections = [],         // optional [{ from, title }] — named sections grouping the chapters
  verses = [],           // verse numbers of the current chapter
  onBook, onChapter, onVerse,
}) {
  const [open, setOpen] = useState(null);   // 'book' | 'chapter' | 'verse' | null
  const [query, setQuery] = useState('');
  const rootRef = useRef(null);
  const curRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = e => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(null); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(null); } };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    const id = requestAnimationFrame(() => curRef.current?.scrollIntoView({ block: 'center' }));
    return () => { document.removeEventListener('pointerdown', onDown, true); window.removeEventListener('keydown', onKey, true); cancelAnimationFrame(id); };
  }, [open]);

  const toggle = w => { setQuery(''); setOpen(o => (o === w ? null : w)); };
  const pick = (fn, ...a) => { setOpen(null); fn && fn(...a); };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return books;
    return books.filter(b => String(b.name || '').toLowerCase().includes(q));
  }, [books, query]);

  const groups = useMemo(() => {
    if (!sections.length) return [{ title: '', list: chapters }];
    return sections.map((s, i) => {
      const next = sections[i + 1]?.from ?? Infinity;
      return { title: s.title, list: chapters.filter(c => c >= s.from && c < next) };
    }).filter(g => g.list.length);
  }, [sections, chapters]);

  return (
    <div className="pp-root" ref={rootRef}>
      <div className="pp-slot pp-slot-book">
        <button type="button" className={`pp-btn pp-btn-book ${open === 'book' ? 'on' : ''}`} onClick={() => toggle('book')}
                aria-haspopup="listbox" aria-expanded={open === 'book'} title="Choose a book">
          <span className="pp-btn-txt">{bookLabel || 'Book'}</span><span className="pp-caret" aria-hidden="true">▾</span>
        </button>
        {open === 'book' && (
          <div className="pp-panel pp-panel-books" role="listbox" aria-label="Books">
            <input className="pp-find" placeholder="Find a book…" value={query} autoFocus
                   onChange={e => setQuery(e.target.value)}
                   onKeyDown={e => { if (e.key === 'Enter' && filtered[0]) pick(onBook, filtered[0].id); }} />
            <div className="pp-books">
              {filtered.map((b, i) => (
                <button type="button" key={b.id} ref={b.id === bookId ? curRef : null}
                        className={`pp-book ${b.id === bookId ? 'cur' : ''}`} onClick={() => pick(onBook, b.id)}>
                  <span className="pp-book-idx">{books.indexOf(b) + 1}</span>
                  <span className="pp-book-name">{b.name}</span>
                </button>
              ))}
              {!filtered.length && <div className="pp-empty">No match.</div>}
            </div>
          </div>
        )}
      </div>

      <div className="pp-slot">
        <button type="button" className={`pp-btn ${open === 'chapter' ? 'on' : ''}`} onClick={() => toggle('chapter')}
                aria-haspopup="listbox" aria-expanded={open === 'chapter'} title="Choose a chapter" disabled={!chapters.length}>
          <span className="pp-btn-txt">{chapter ?? 'Ch.'}</span><span className="pp-caret" aria-hidden="true">▾</span>
        </button>
        {open === 'chapter' && (
          <div className="pp-panel pp-panel-grid" role="listbox" aria-label="Chapters">
            <div className="pp-head">{bookLabel} — chapters</div>
            {groups.map((g, gi) => (
              <div key={gi} className="pp-group">
                {g.title ? <div className="pp-group-title">{g.title}</div> : null}
                <div className="pp-grid">
                  {g.list.map(c => (
                    <button type="button" key={c} ref={c === chapter ? curRef : null}
                            className={`pp-cell ${c === chapter ? 'cur' : ''}`} onClick={() => pick(onChapter, c)}>{c}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <span className="pp-colon" aria-hidden="true">:</span>

      <div className="pp-slot">
        <button type="button" className={`pp-btn ${open === 'verse' ? 'on' : ''}`} onClick={() => toggle('verse')}
                aria-haspopup="listbox" aria-expanded={open === 'verse'} title="Choose a verse" disabled={!verses.length}>
          <span className="pp-btn-txt">{verse ?? '–'}</span><span className="pp-caret" aria-hidden="true">▾</span>
        </button>
        {open === 'verse' && (
          <div className="pp-panel pp-panel-grid pp-panel-verses" role="listbox" aria-label="Verses">
            <div className="pp-head">{bookLabel} {chapter} — verses</div>
            <div className="pp-grid">
              {verses.map(v => (
                <button type="button" key={v} ref={v === verse ? curRef : null}
                        className={`pp-cell ${v === verse ? 'cur' : ''}`} onClick={() => pick(onVerse, v)}>{v}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

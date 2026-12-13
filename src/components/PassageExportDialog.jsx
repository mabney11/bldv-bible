/**
 * PassageExportDialog — a chapter, highlighted verses, or a collection (search results) as
 *   • TEXT: "[1] …" one verse a line, readable in any editor — Copy / Download .txt
 *   • IMAGE: one large picture sharp enough to zoom into (lib/chapterCard.js) — Download PNG / Copy
 * in either edition: the BLD translation or the common-English mirror (fieldy, 2026-12-13).
 * The verses come from `load(edition)` -> { sections: [{title, verses:[{verse,text}]}], sources }.
 */
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { drawChapterSheet, SHEET_LAYOUTS, SHEET_SHARPNESS, sheetFileName } from '../lib/chapterCard.js';
import { loadCardFonts } from '../lib/verseCard.js';
import { TYPEFACES } from '../lib/typefaces.js';
import { readerPrefs } from '../lib/readerExport.js';
import { EDITIONS, MIRROR_NOTICE, MIRROR_NOTICE_HEAD, plainText, mirrorSafe } from '../lib/edition.js';
import { CloseLabel } from './CloseRemove.jsx';
import '@fontsource/alegreya/600.css';
import '@fontsource/alegreya/800.css';
import '@fontsource/ysabeau/800.css';
import './VerseImageDialog.css';
import './PassageExportDialog.css';

const PREF_KEY = 'passage-export-prefs';
const GLOSSES = [
  { id: 'both', label: 'Both' },
  { id: 'hebrew', label: 'Hebrew only' },
  { id: 'gloss', label: 'English only' },
];
const PAPERS = [
  { id: 'night', label: 'Night' },
  { id: 'parchment', label: 'Parchment' },
  { id: 'white', label: 'White' },
];
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch { return {}; } };

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function PassageExportDialog({
  open, onClose, title, heading, load, edition: editionDefault = 'bld', glossMode: glossDefault, theme: themeDefault, typeface, initialTab = 'text', rootTokens = false,
}) {
  const saved = useRef(loadPrefs()).current;
  const [tab, setTab] = useState(initialTab);
  const [edition, setEdition] = useState(editionDefault);
  const [glossMode, setGlossMode] = useState(glossDefault || 'both');
  const [paper, setPaper] = useState(PAPERS.some(p => p.id === saved.paper) ? saved.paper : (themeDefault || 'night'));
  const [columns, setColumns] = useState(SHEET_LAYOUTS.some(l => l.id === saved.columns) ? saved.columns : 2);
  const [sharp, setSharp] = useState(SHEET_SHARPNESS.some(s => s.id === saved.sharp) ? saved.sharp : 1.5);
  const [fontId, setFontId] = useState(() => {
    const want = saved.font || typeface || readerPrefs().typeface;
    return TYPEFACES.some(f => f.id === want) ? want : TYPEFACES[0].id;
  });
  const family = (TYPEFACES.find(f => f.id === fontId) || TYPEFACES[0]).stack;
  const [data, setData] = useState(null);      // { sections, sources } for `edition`
  const [busy, setBusy] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [msg, setMsg] = useState('');
  const previewRef = useRef(null);

  useEffect(() => { if (open) { setEdition(editionDefault); setTab(initialTab); } }, [open, editionDefault, initialTab]);
  useEffect(() => {
    try { localStorage.setItem(PREF_KEY, JSON.stringify({ paper, columns, sharp, font: fontId })); } catch { /* */ }
  }, [paper, columns, sharp, fontId]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setData(null);
    load(edition).then(d => { if (live) setData(d || { sections: [], sources: [] }); })
      .catch(() => { if (live) setData({ sections: [], sources: [] }); });
    return () => { live = false; };
  }, [open, edition, load]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setFontsReady(false);
    loadCardFonts(family).then(() => { if (live) setFontsReady(true); });
    return () => { live = false; };
  }, [open, family]);

  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const count = useMemo(() => (data?.sections || []).reduce((a, s) => a + s.verses.filter(v => v.text).length, 0), [data]);
  const text = useMemo(() => (data ? plainText(data.sections, { glossMode, edition }) : ''), [data, glossMode, edition]);
  const sourcesLine = useMemo(() => {
    if (edition !== 'mirror' || !data?.sources?.length) return '';
    return 'English: ' + data.sources.map(s => s.label).join(' · ');
  }, [data, edition]);

  const sheetOpts = useCallback(scale => ({
    sections: (data?.sections || []).map(s => ({
      ...s, verses: s.verses.filter(v => v.text).map(v => ({ ...v, text: edition === 'mirror' ? mirrorSafe(v.text) : v.text })),
    })),
    heading, edition, notice: MIRROR_NOTICE, sourcesLine,
    theme: paper, family, glossMode: edition === 'mirror' ? 'both' : glossMode, columns, scale,
  }), [data, heading, edition, sourcesLine, paper, family, glossMode, columns]);

  const full = useMemo(() => (data && tab === 'image' && count
    ? drawChapterSheet(null, sheetOpts(sharp), { measureOnly: true }) : null), [data, tab, count, sheetOpts, sharp]);

  // preview: the same sheet drawn small (every size in it scales together, so the lines break the same)
  useEffect(() => {
    if (!open || tab !== 'image' || !data || !count || !previewRef.current) return;
    drawChapterSheet(previewRef.current, sheetOpts(0.32));
  }, [open, tab, data, count, sheetOpts, fontsReady]);

  const flash = t => { setMsg(t); setTimeout(() => setMsg(''), 2600); };
  const fileBase = sheetFileName(title, edition).replace(/\.png$/, '');

  const copyText = async () => {
    try { await navigator.clipboard.writeText(text); flash('Text copied'); }
    catch {
      const ta = document.querySelector('.pe-text');
      if (ta) { ta.select(); document.execCommand('copy'); flash('Text copied'); }
    }
  };
  const downloadText = () => saveBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${fileBase}.txt`);

  const makePng = async () => {
    setBusy(true);
    try {
      await new Promise(r => setTimeout(r, 30));
      const c = document.createElement('canvas');
      drawChapterSheet(c, sheetOpts(sharp));
      return await new Promise(r => c.toBlob(r, 'image/png'));
    } finally { setBusy(false); }
  };
  const downloadPng = async () => { const b = await makePng(); if (b) saveBlob(b, `${fileBase}.png`); else flash('The browser could not make a picture this large — choose Standard.'); };
  const copyPng = async () => {
    try { const b = await makePng(); await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': b })]); flash('Image copied'); }
    catch { flash('This browser cannot copy images — use Download.'); }
  };

  if (!open) return null;
  const mirror = edition === 'mirror';

  // from the search box (inside the bar, whose backdrop filter traps a fixed overlay) it goes to <body>
  const wrap = node => (rootTokens && typeof document !== 'undefined' ? createPortal(node, document.body) : node);
  return wrap(
    <div className="vi-scrim" onClick={onClose}>
      <div className={`vi-dialog pe-dialog ${rootTokens ? 'vi-dialog-root' : ''}`} role="dialog" aria-label={`Text and image of ${title}`} onClick={e => e.stopPropagation()}>
        <div className="vi-head">
          <span className="vi-title">{title}</span>
          <button className="vi-close x-close-btn" onClick={onClose} aria-label="Close"><CloseLabel /></button>
        </div>

        <div className="vi-opts">
          <div className="vi-row"><span className="vi-label">Text</span>
            <div className="vi-group">{EDITIONS.map(e => (
              <button key={e.id} className={`vi-chip ${edition === e.id ? 'on' : ''}`} onClick={() => setEdition(e.id)} title={e.note}>
                {e.id === 'mirror' ? '≡ Common English' : 'BLD'}
              </button>
            ))}</div>
          </div>
          {!mirror && (
            <div className="vi-row"><span className="vi-label">Words</span>
              <div className="vi-group">{GLOSSES.map(g => (
                <button key={g.id} className={`vi-chip ${glossMode === g.id ? 'on' : ''}`} onClick={() => setGlossMode(g.id)}>{g.label}</button>
              ))}</div>
            </div>
          )}
          <div className="vi-row"><span className="vi-label">Save as</span>
            <div className="vi-group">
              <button className={`vi-chip ${tab === 'text' ? 'on' : ''}`} onClick={() => setTab('text')}>Plain text</button>
              <button className={`vi-chip ${tab === 'image' ? 'on' : ''}`} onClick={() => setTab('image')}>Image</button>
            </div>
          </div>
        </div>

        {mirror && (
          <div className="pe-notice"><b>{MIRROR_NOTICE_HEAD}.</b> {MIRROR_NOTICE}{sourcesLine && <span className="pe-sources">{sourcesLine}</span>}</div>
        )}

        {!data ? (
          <div className="pe-state">Gathering the verses…</div>
        ) : !count ? (
          <div className="pe-state">{mirror ? 'No common English for these verses yet.' : 'No English text for these verses yet.'}</div>
        ) : tab === 'text' ? (
          <>
            <textarea className="pe-text" readOnly value={text} rows={12} spellCheck={false} onFocus={e => e.target.select()} />
            <div className="vi-actions">
              <button className="vi-btn vi-primary" onClick={copyText}>Copy text</button>
              <button className="vi-btn" onClick={downloadText}>Download .txt</button>
              <span className="vi-msg">{msg || `${count} ${count === 1 ? 'verse' : 'verses'}`}</span>
            </div>
          </>
        ) : (
          <>
            <div className="vi-preview pe-preview"><canvas ref={previewRef} className="vi-canvas pe-canvas" /></div>
            <div className="vi-opts">
              <div className="vi-row"><span className="vi-label">Layout</span>
                <div className="vi-group">{SHEET_LAYOUTS.map(l => (
                  <button key={l.id} className={`vi-chip ${columns === l.id ? 'on' : ''}`} onClick={() => setColumns(l.id)} title={l.note}>{l.label}</button>
                ))}</div>
              </div>
              <div className="vi-row"><span className="vi-label">Paper</span>
                <div className="vi-group">{PAPERS.map(p => (
                  <button key={p.id} className={`vi-chip ${paper === p.id ? 'on' : ''}`} onClick={() => setPaper(p.id)}>{p.label}</button>
                ))}</div>
              </div>
              <div className="vi-row"><span className="vi-label">Detail</span>
                <div className="vi-group">{SHEET_SHARPNESS.map(s => (
                  <button key={s.id} className={`vi-chip ${sharp === s.id ? 'on' : ''}`} onClick={() => setSharp(s.id)}>{s.label}</button>
                ))}</div>
              </div>
              <div className="vi-row"><span className="vi-label">Font</span>
                <select className="vi-select" value={fontId} onChange={e => setFontId(e.target.value)}>
                  {TYPEFACES.map(f => <option key={f.id} value={f.id}>{f.label} — {f.note}</option>)}
                </select>
              </div>
            </div>
            <div className="vi-actions">
              <button className="vi-btn vi-primary" disabled={busy} onClick={downloadPng}>{busy ? 'Drawing…' : 'Download PNG'}</button>
              {typeof window !== 'undefined' && window.ClipboardItem && <button className="vi-btn" disabled={busy} onClick={copyPng}>Copy</button>}
              <span className="vi-msg">{msg || (full ? `${full.W.toLocaleString()} × ${full.H.toLocaleString()} px${full.scale < sharp ? ' (as sharp as the browser allows)' : ''}` : '')}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

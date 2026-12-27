// ModifiersDialog — every modification the server can put on a word, and fieldy's own wording for each (2026-12-24: "this new
// 'modifiers' button pops up a window with all the modifications that may or may not be present in the current verse. I should be able
// to change the yod prefix from 'He/It', or any other modification such as the hey (causing) or (emphatic)").
// The open verse's modifications come first. A wording is kept once (server/lexicon/modifier-labels.json) and used everywhere.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiAdminModifiers, apiAdminSaveModifiers } from '../lib/api.js';
import { modifierKey } from '../lib/modifierKey.js';
import { paleoToSVG } from '../lib/paleoGlyphs.js';
import { CloseLabel } from './CloseRemove.jsx';
import SpellField from './SpellField.jsx';
import { spellOk } from './SpellAsk.jsx';
import '../lib/morphColors.css';
import './ModifiersDialog.css';

const GROUPS = [
  ['Joined in front (and, the, in …)', /^mod-(conj|art|prep|inrg)/],
  ['Verb prefixes: who does it', /^pfm-/],
  ['Verb stems: how it is done', /^vbs-/],
  ['Pronoun endings: whose, or to whom', /^prs-/],
  ['Verb endings', /^vbe-/],
  ['Noun endings', /^nme-/],
  ['Other letters', /./],
];
const RARE = 50;          // fewer words than this in the whole corpus
const groupOf = css => GROUPS.findIndex(g => g[1].test(css));

function Row({ it, value, saved, onChange, bookName }) {
  const changed = value !== undefined;
  const text = changed ? (value ?? '') : (saved ?? '');
  const custom = changed ? !!text.trim() : !!saved;
  return (
    <div className={`mdl-row${changed ? ' is-changed' : ''}`}>
      <span className="mdl-letters" dir="rtl">
        {it.letters.map(l => <span key={l} className={`${it.css} clickable-comp mdl-glyph`} aria-label={l} dangerouslySetInnerHTML={{ __html: paleoToSVG(l) }} />)}
      </span>
      <label className="mdl-field">
        <span className="mdl-base">{it.label}{custom && <em> → yours</em>}</span>
        <SpellField className="mdl-input" value={text} placeholder={it.label} maxLength={40} aria-label={`Wording for ${it.label}`}
               onChange={e => onChange(it.key, e.target.value)} />
      </label>
      <span className="mdl-meta">
        {it.count.toLocaleString()} {it.count === 1 ? 'word' : 'words'}
        {it.ref && <a href={`/translate?book=${it.ref[0]}&chapter=${it.ref[1]}&verse=${it.ref[2]}`} target="_blank" rel="noreferrer">{bookName(it.ref[0])} {it.ref[1]}:{it.ref[2]}</a>}
      </span>
      <button type="button" className="mdl-reset" disabled={!custom} onClick={() => onChange(it.key, '')} title={`Back to "${it.label}"`}>Reset</button>
    </div>
  );
}

export default function ModifiersDialog({ blocks, refLabel, bookName, onClose, onSaved }) {
  const [data, setData] = useState(null);
  const [edits, setEdits] = useState({});           // key -> text ('' = back to the baked label)
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [askLeave, setAskLeave] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => { apiAdminModifiers().then(setData).catch(e => setMsg({ bad: true, text: `Could not load the modifications: ${e.message}` })); }, []);
  useEffect(() => { boxRef.current?.focus(); }, []);

  const inVerse = useMemo(() => {
    const m = new Map();
    for (const b of blocks || []) for (const c of b.components || []) { const k = modifierKey(c); if (k && !m.has(k)) m.set(k, c); }
    return m;
  }, [blocks]);
  // a modification of this verse the baked list does not hold yet still gets a row
  const items = useMemo(() => {
    if (!data) return [];
    const have = new Set(data.items.map(i => i.key));
    const extra = [...inVerse].filter(([k]) => !have.has(k)).map(([k, c]) => ({
      key: k, css: c.css, letters: c.paleo ? [c.paleo] : [], count: 1, ref: null, label: String(c.mod_from || c.translation || '').replace(/^\[|\]$/g, '') }));
    return [...extra, ...data.items];
  }, [data, inVerse]);

  const change = (key, text) => { setMsg(null); setAskLeave(false); setEdits(e => {
    const n = { ...e }, saved = data?.labels[key] ?? '';
    if (text === saved) delete n[key]; else n[key] = text;
    return n;
  }); };
  const n = Object.keys(edits).length;
  const leave = () => { if (n && !askLeave) { setAskLeave(true); return; } onClose(); };

  const save = async () => {
    if (!(await spellOk(...Object.values(edits)))) return;
    setSaving(true); setMsg(null);
    try {
      const base = new Map(items.map(i => [i.key, i.label]));
      const changes = Object.fromEntries(Object.entries(edits).map(([k, v]) => { const t = v.trim(); return [k, !t || t === base.get(k) ? null : t]; }));
      const r = await apiAdminSaveModifiers(changes);
      setData(d => ({ ...d, labels: r.labels })); setEdits({}); setAskLeave(false);
      setMsg({ text: 'Saved. The word chips use it now; the reading text follows in a few minutes.' });
      onSaved?.(r.labels);
    } catch (e) { setMsg({ bad: true, text: `Not saved: ${e.message}` }); }
    finally { setSaving(false); }
  };

  const needle = q.trim().toLowerCase();
  const hit = i => !needle || i.label.toLowerCase().includes(needle) || (data.labels[i.key] || '').toLowerCase().includes(needle) || i.letters.some(l => l.includes(q.trim()));
  const shown = items.filter(hit);
  const row = i => <Row key={i.key} it={i} value={edits[i.key]} saved={data.labels[i.key]} onChange={change} bookName={bookName} />;
  const here = shown.filter(i => inVerse.has(i.key));
  const rest = shown.filter(i => !inVerse.has(i.key));
  const common = rest.filter(i => i.count >= RARE || data?.labels[i.key]), rare = rest.filter(i => !common.includes(i));

  return createPortal(
    <div className="mdl-back" onMouseDown={e => { if (e.target === e.currentTarget) leave(); }}>
      <div className="mdl-box" role="dialog" aria-modal="true" aria-label="Modifiers" tabIndex={-1} ref={boxRef}
           onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') leave(); }}>
        <header className="mdl-head">
          <h2>Modifiers</h2>
          <input className="mdl-input mdl-search" type="search" placeholder="Find: causing, his, plural…" value={q} onChange={e => setQ(e.target.value)} aria-label="Find a modification" />
          <button type="button" className="x-close-btn" onClick={leave}><CloseLabel /></button>
        </header>
        <p className="mdl-note">A new wording applies to that modification in every verse. Verses you have saved keep your text.</p>
        <div className="mdl-list">
          {!data && !msg && <p className="mdl-empty">Loading…</p>}
          {data && !shown.length && <p className="mdl-empty">No modification matches “{q}”.</p>}
          {here.length > 0 && <section><h3 className="mdl-here">In {refLabel || 'this verse'}</h3>{here.map(row)}</section>}
          {data && GROUPS.map(([name], g) => { const l = common.filter(i => groupOf(i.css) === g); return l.length ? <section key={name}><h3>{name}</h3>{l.map(row)}</section> : null; })}
          {rare.length > 0 && <details open={!!needle || undefined}><summary>Rare: {rare.length} more, each on fewer than {RARE} words</summary>{rare.map(row)}</details>}
        </div>
        <footer className="mdl-foot">
          <span className={`mdl-msg${msg?.bad ? ' bad' : ''}`} role="status">
            {askLeave ? `${n} unsaved ${n === 1 ? 'change' : 'changes'}. Close again to drop ${n === 1 ? 'it' : 'them'}.` : msg?.text || (n ? `${n} unsaved ${n === 1 ? 'change' : 'changes'}` : '')}
          </span>
          <button type="button" className="mdl-save" disabled={!n || saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
        </footer>
      </div>
    </div>, document.body);
}

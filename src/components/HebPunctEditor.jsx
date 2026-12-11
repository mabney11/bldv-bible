// HebPunctEditor — the punctuated Hebrew reading line in Translation Studio, and fieldy's way to fix it himself
// (2026-12-10: "I dont want the ability to typo or modify the transliterations but I should be able to add or remove
// punctuation freely" / "have the way to make this final").
// Editing is one text box holding the line; any change that would alter a word's letters is refused on the spot, so
// only punctuation, quotes and spaces can change. Straight quotes typed are turned into “ ” ‘ ’. Save sends the marks
// per word (never the words) to PUT /api/heb-punct/verse, which stores them and marks the verse final ("by you").
import { useEffect, useMemo, useState } from 'react';
import { computeWordParts } from './WordBlock.jsx';
import { renderHebrewProseNodes } from '../pages/Reader.jsx';
import { getAdminStatus } from '../lib/localOverlay.js';
import { withEnglishPunct } from '../lib/englishPunct.js';
import './HebPunctEditor.css';

const MARKS = ',;:.?!—…“”‘’()';
const OPENERS = '“‘(';
const key = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const isKeyChar = ch => /[\p{L}\p{N}]/u.test(ch);

function wordsOf(blocks) {
  return (blocks || []).map(b => {
    const ords = (b.sourceTokens || []).map(t => t.token_ordinal).filter(Number.isInteger);
    if (!ords.length && Number.isInteger(b.token_ordinal)) ords.push(b.token_ordinal);
    return { text: computeWordParts(b).transliterations.map(t => t.text).join(''), ords, b: b.punctBefore || '', a: b.punctAfter || '' };
  }).filter(w => w.text && w.ords.length);
}
const compose = ws => ws.map(w => `${w.b}${w.text}${w.a}`).join(' ');

// straight quotes -> curly, by position (an opening one at the start or after a space / opener)
function curl(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], prev = out[out.length - 1];
    const opening = !prev || /\s/.test(prev) || OPENERS.includes(prev) || prev === '—';
    if (ch === '"') out += opening ? '“' : '”';
    else if (ch === "'") out += opening ? '‘' : '’';
    else out += ch;
  }
  return out;
}

// the marks of an edited line -> per word {b, a}; null if a word changed
function marksOf(text, ws) {
  if (key(text) !== key(ws.map(w => w.text).join(''))) return null;
  const ends = []; let n = 0;
  for (const w of ws) { n += key(w.text).length; ends.push(n); }
  const at = p => { const i = ends.findIndex(e => p < e); return i < 0 ? ws.length - 1 : i; };
  const out = ws.map(() => ({ b: '', a: '' }));
  let pos = 0;
  for (const ch of text) {
    if (isKeyChar(ch)) { pos += key(ch).length; continue; }
    if (!MARKS.includes(ch)) continue;
    if (OPENERS.includes(ch) || pos === 0) out[at(pos)].b += ch;
    else out[at(pos - 1)].a += ch;
  }
  return out;
}

// english: the verse's reading text. When it can be read, the line's marks come from it (fieldy 2026-12-10: "implied
// from the english transliteration … I dont have to make changes in multiple places") and there is nothing to edit here.
export default function HebPunctEditor({ blocks: rawBlocks, english, book, chapter, verse, onSaved }) {
  const blocks = useMemo(() => withEnglishPunct(rawBlocks || [], english), [rawBlocks, english]);
  const fromEnglish = !!blocks?.[0]?.punctFromEnglish;
  const ws = useMemo(() => wordsOf(blocks), [blocks]);
  const original = useMemo(() => compose(ws), [ws]);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(original);
  const [warn, setWarn] = useState('');
  const [saving, setSaving] = useState(false);
  const [final, setFinal] = useState(null);
  const [canEdit, setCanEdit] = useState(false);     // the owner (or a local server with no admin key)
  useEffect(() => { getAdminStatus().then(st => setCanEdit(!!st?.isAdmin || !st?.configured)); }, []);

  useEffect(() => { setText(original); setEditing(false); setWarn(''); }, [original]);
  useEffect(() => {
    let off = false;
    setFinal(null);
    fetch(`/api/heb-punct/verse?book=${book}&chapter=${chapter}&verse=${verse}`).then(r => r.json())
      .then(d => { if (!off) setFinal(d?.final ? d : null); }).catch(() => {});
    return () => { off = true; };
  }, [book, chapter, verse]);

  if (!ws.length) return null;

  const onChange = e => {
    const next = curl(e.target.value);
    const bad = [...next].find(ch => !isKeyChar(ch) && !/\s/.test(ch) && ch !== '-' && !MARKS.includes(ch));
    if (bad) { setWarn(`“${bad}” isn't a punctuation mark this line takes.`); return; }
    if (key(next) !== key(original)) { setWarn('Only punctuation can change — the words stay as they are.'); return; }
    setWarn(''); setText(next);
  };

  const save = async () => {
    const marks = marksOf(text, ws);
    if (!marks) { setWarn('The words changed — nothing saved.'); return; }
    setSaving(true); setWarn('');
    try {
      const r = await fetch('/api/heb-punct/verse', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ book, chapter, verse, words: ws.map((w, i) => ({ ords: w.ords, b: marks[i].b, a: marks[i].a })) }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      // the blocks the page shows take the new marks right away (the token endpoint may be cached for a minute)
      const byOrd = new Map(ws.map((w, i) => [w.ords.join(','), marks[i]]));
      const nextBlocks = (blocks || []).map(b => {
        const ords = (b.sourceTokens || []).map(t => t.token_ordinal);
        if (!ords.length && Number.isInteger(b.token_ordinal)) ords.push(b.token_ordinal);
        const m = byOrd.get(ords.join(','));
        if (!m) return b;
        const nb = { ...b, punctBefore: m.b || undefined, punctAfter: m.a || undefined };
        if (!m.b) delete nb.punctBefore;
        if (!m.a) delete nb.punctAfter;
        return nb;
      });
      setFinal({ final: true, at: d.at });
      setEditing(false);
      onSaved?.(nextBlocks);
    } catch (e) {
      setWarn(`Not saved: ${e.message}`);
    } finally { setSaving(false); }
  };

  return (
    <div className="hpe">
      {!editing ? (
        <div className="hpe-row">
          <div className="rd-heb tr-heb-reading hpe-line">{renderHebrewProseNodes(blocks)}</div>
          <div className="hpe-side">
            {fromEnglish && <span className="hpe-final" title="Punctuation and quotes are read from the English translation — change them there">from the English</span>}
            {!fromEnglish && final && <span className="hpe-final" title={final.at ? `Made final ${final.at} UTC` : 'Made final by you'}>✓ final</span>}
            {canEdit && !fromEnglish && <button type="button" className="hpe-btn" onClick={() => { setText(original); setEditing(true); }}>✎ Punctuation</button>}
          </div>
        </div>
      ) : (
        <div className="hpe-edit">
          <textarea className="hpe-input" value={text} onChange={onChange} spellCheck={false} rows={2} autoFocus
                    onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } if (e.key === 'Escape') setEditing(false); }} />
          <div className="hpe-bar">
            <span className="hpe-hint">Add or remove <b>, ; : . ? ! — “ ” ‘ ’</b> — the words are locked. Ctrl+Enter saves.</span>
            {warn && <span className="hpe-warn">{warn}</span>}
            <button type="button" className="hpe-btn" onClick={() => { setText(original); setEditing(false); setWarn(''); }}>Cancel</button>
            <button type="button" className="hpe-btn hpe-save" disabled={saving || text === original} onClick={save}>
              {saving ? 'Saving…' : 'Save as final'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

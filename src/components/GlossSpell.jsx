// GlossSpell — the red wave under a misspelled word inside a (gloss) in Translation Studio, and the box that corrects it.
// What counts as misspelled: src/lib/glossSpell.js. The wave is a CSS custom highlight: it is painted over the text and
// never put INTO it, so the saved rich_text can not pick it up. A browser without that feature still gets the line below.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiAdminSpellWords, apiAdminAddSpellWord } from '../lib/api.js';
import { makeDictionary, checkGlosses, suggest } from '../lib/glossSpell.js';
import './GlossSpell.css';

const MARK = 'gloss-spell';
const canPaint = typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined';

let dictP = null;
const loadDictionary = () => (dictP ||= import('../lib/gloss-words.txt?raw').then(m => makeDictionary(m.default)).catch(e => { dictP = null; throw e; }));

// The editor's text and where each piece of it sits, a new line wherever the page shows one.
function readEditor(el) {
  const parts = []; let text = '';
  (function walk(n) {
    for (const c of n.childNodes) {
      if (c.nodeType === Node.TEXT_NODE) { parts.push({ node: c, start: text.length }); text += c.data; continue; }
      const block = /^(DIV|P|BR|LI|BLOCKQUOTE)$/.test(c.nodeName);
      if (block && text && !text.endsWith('\n')) text += '\n';
      walk(c);
      if (block && !text.endsWith('\n')) text += '\n';
    }
  })(el);
  const at = (pos, isEnd) => {
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].start < pos || (!isEnd && parts[i].start === pos)) return [parts[i].node, pos - parts[i].start];
    return [parts[0].node, 0];
  };
  return { text, range: ({ start, end }) => { const r = document.createRange(); r.setStart(...at(start)); r.setEnd(...at(end, true)); return r; } };
}

export default function GlossSpell({ editorRef, onAdded }) {
  const [dict, setDict] = useState(null);
  const [own, setOwn] = useState(null);             // his words; null = not the owner, so nothing can be added
  const [bad, setBad] = useState([]);
  const [open, setOpen] = useState(null);           // { word, range, x, y, options }
  const [err, setErr] = useState('');
  const badRef = useRef([]);
  const popRef = useRef(null);

  useEffect(() => {
    let off = false;
    loadDictionary().then(d => { if (!off) setDict(d); }).catch(() => {});
    apiAdminSpellWords().then(d => { if (!off) setOwn(new Set(d.words)); }).catch(() => {});
    return () => { off = true; };
  }, []);

  const show = useCallback(b => {
    const r = b.range.getBoundingClientRect();
    setErr('');
    setOpen({ word: b.word, range: b.range, x: Math.max(8, Math.min(r.left, window.innerWidth - 268)), top: r.top, y: r.bottom + 6, options: suggest(b.word, dict) });
  }, [dict]);

  useEffect(() => {
    const el = editorRef.current;
    if (!el || !dict) return;
    let timer = 0, pause = 0, typing = false;
    const check = () => {
      const doc = readEditor(el);
      let list = checkGlosses(doc.text, dict, own || undefined).map(b => ({ word: b.word, range: doc.range(b) }));
      if (typing) {                                  // the word still being typed is not wrong yet
        const s = window.getSelection();
        if (s?.rangeCount && s.isCollapsed && el.contains(s.anchorNode)) {
          const caret = s.getRangeAt(0);
          list = list.filter(b => caret.compareBoundaryPoints(Range.START_TO_END, b.range) !== 0 && !(caret.startContainer === b.range.endContainer && caret.startOffset === b.range.endOffset));
        }
      }
      badRef.current = list; setBad(list);
      if (canPaint) CSS.highlights.set(MARK, new Highlight(...list.map(b => b.range)));
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(check, 80); };
    const mo = new MutationObserver(() => { setOpen(null); later(); });
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    const onInput = () => { typing = true; clearTimeout(pause); pause = setTimeout(() => { typing = false; check(); }, 1200); };
    const onClick = e => {
      const hit = badRef.current.find(b => [...b.range.getClientRects()].some(r => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom));
      if (hit && window.getSelection()?.isCollapsed) show(hit);
    };
    el.addEventListener('input', onInput); el.addEventListener('click', onClick);
    check();
    return () => {
      mo.disconnect(); clearTimeout(timer); clearTimeout(pause);
      el.removeEventListener('input', onInput); el.removeEventListener('click', onClick);
      if (canPaint) CSS.highlights.delete(MARK);
    };
  }, [editorRef, dict, own, show]);

  useEffect(() => {
    if (!open) return;
    const away = e => { if (!popRef.current?.contains(e.target)) setOpen(null); };
    const esc = e => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc);
    window.addEventListener('scroll', away, true); window.addEventListener('resize', away);
    return () => {
      document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', away, true); window.removeEventListener('resize', away);
    };
  }, [open]);

  // insertText, like every other change in this editor: Ctrl+Z takes it back
  const replace = s => {
    editorRef.current?.focus({ preventScroll: true });
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(open.range);
    document.execCommand('insertText', false, s);
    setOpen(null);
  };
  const add = async () => {
    try {
      const d = await apiAdminAddSpellWord(open.word);
      setOwn(new Set(d.words)); setOpen(null); onAdded?.(open.word);
    } catch (e) { setErr(`Not added: ${e.message}`); }
  };

  return (
    <>
      {bad.length > 0 && (
        <div className="gsp-line" role="status">
          <span>Check spelling:</span>
          {bad.map((b, i) => <button key={i} type="button" className="gsp-word" onClick={() => show(b)}>{b.word}</button>)}
        </div>
      )}
      {open && createPortal(
        <div ref={popRef} className="gsp-pop" role="dialog" aria-label={`Spelling of ${open.word}`}
             style={{ left: open.x, ...(open.y > window.innerHeight - 260 ? { bottom: window.innerHeight - open.top + 6 } : { top: open.y }) }}>
          {open.options.length === 0 && <div className="gsp-none">No suggestion for “{open.word}”</div>}
          {open.options.map(s => <button key={s} type="button" className="gsp-opt" onMouseDown={e => e.preventDefault()} onClick={() => replace(s)}>{s}</button>)}
          {own && <button type="button" className="gsp-add" onMouseDown={e => e.preventDefault()} onClick={add}>Add “{open.word}” to my words</button>}
          {err && <div className="gsp-none">{err}</div>}
        </div>, document.body)}
    </>
  );
}

// GlossSpell — the red wave under a misspelled word inside a (gloss) in Translation Studio, and the box that corrects it.
// What counts as misspelled: src/lib/glossSpell.js. The wave is a CSS custom highlight: it is painted over the text and
// never put INTO it, so the saved rich_text can not pick it up. A browser without that feature still gets the line below.
import { useCallback, useEffect, useRef, useState } from 'react';
import { checkGlosses } from '../lib/glossSpell.js';
import { useSpell } from '../lib/useSpell.js';
import SpellPop from './SpellPop.jsx';
import './GlossSpell.css';

const MARK = 'gloss-spell';
const canPaint = typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined';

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
  const { dict, own, add } = useSpell();
  const [bad, setBad] = useState([]);
  const [open, setOpen] = useState(null);           // { word, range, at }
  const badRef = useRef([]);
  const show = useCallback(b => setOpen({ ...b, at: b.range.getBoundingClientRect() }), []);
  const close = useCallback(() => setOpen(null), []);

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

  // insertText, like every other change in this editor: Ctrl+Z takes it back
  const replace = s => {
    editorRef.current?.focus({ preventScroll: true });
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(open.range);
    document.execCommand('insertText', false, s);
    setOpen(null);
  };

  return (
    <>
      {bad.length > 0 && (
        <div className="gsp-line" role="status">
          <span>Check spelling:</span>
          {bad.map((b, i) => <button key={i} type="button" className="gsp-word" onClick={() => show(b)}>{b.word}</button>)}
        </div>
      )}
      {open && <SpellPop word={open.word} at={open.at} dict={dict} own={own} add={add} onPick={replace} onAdded={onAdded} onClose={close} />}
    </>
  );
}

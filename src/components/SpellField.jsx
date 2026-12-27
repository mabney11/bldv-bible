// SpellField — an <input> (or `multiline` <textarea>) whose words are spell-checked, for every editor whose text ends up as a
// gloss (fieldy 2026-12-27: "make it spellcheck my lexicon editors too, since words are injected from there"). It takes the
// props of the field it replaces. A text field can not underline part of its own text, so a copy of the text with
// see-through letters lies over it and carries the waves; the value itself is never touched.
//   wrapClass  class of the box around the field (a flex size goes here)      check={false}  a plain field (JSON values)
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { checkWords } from '../lib/glossSpell.js';
import { useSpell } from '../lib/useSpell.js';
import SpellPop from './SpellPop.jsx';
import './GlossSpell.css';

const COPY = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'letterSpacing', 'wordSpacing', 'textTransform', 'textIndent',
  'textAlign', 'direction', 'tabSize', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'];

export default function SpellField({ multiline = false, wrapClass = '', check = true, value, onChange, onClick, onScroll, ...rest }) {
  const Tag = multiline ? 'textarea' : 'input';
  const { dict, own, add } = useSpell(check);
  const field = useRef(null), mirror = useRef(null), pause = useRef(0);
  const [typingAt, setTypingAt] = useState(-1);     // caret while typing: the word that ends there is not wrong yet (not cleared on blur: the line below would push a Save button away under the mouse)
  const [open, setOpen] = useState(null);           // { b, at }
  const text = String(value ?? '');

  const bad = useMemo(() => (dict && check ? checkWords(text, dict, own || undefined) : []).filter(b => b.end !== typingAt), [text, dict, own, check, typingAt]);

  const place = useCallback(() => {
    const f = field.current, m = mirror.current;
    if (!f || !m) return;
    const cs = getComputedStyle(f);
    for (const k of COPY) m.style[k] = cs[k];
    m.style.left = `${f.offsetLeft}px`; m.style.top = `${f.offsetTop}px`;
    m.style.width = `${f.offsetWidth}px`; m.style.height = `${f.offsetHeight}px`;
    const bars = f.offsetWidth - f.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    if (multiline && bars > 0) m.style.paddingRight = `${parseFloat(cs.paddingRight) + bars}px`;
    m.style.whiteSpace = multiline ? 'pre-wrap' : 'pre';
    // one line stands in the middle of an <input>, whatever its height
    m.style.lineHeight = multiline ? cs.lineHeight : `${f.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)}px`;
    m.scrollLeft = f.scrollLeft; m.scrollTop = f.scrollTop;
  }, [multiline]);
  const marked = bad.length > 0;
  useLayoutEffect(place);
  useEffect(() => {
    if (!marked) return;
    const ro = new ResizeObserver(place); ro.observe(field.current);
    const sel = () => { if (document.activeElement === field.current) place(); };       // an <input> scrolls sideways with its caret
    document.addEventListener('selectionchange', sel);
    document.fonts?.ready.then(place);
    return () => { ro.disconnect(); document.removeEventListener('selectionchange', sel); };
  }, [marked, place]);
  useEffect(() => () => clearTimeout(pause.current), []);

  const show = b => setOpen({ b, at: mirror.current.querySelector(`[data-at="${b.start}"]`).getBoundingClientRect() });
  const close = useCallback(() => setOpen(null), []);
  const pick = s => {
    const f = field.current, { b } = open;
    setOpen(null); f.focus();
    f.setSelectionRange(b.start, b.end);
    document.execCommand('insertText', false, s);   // Ctrl+Z takes it back; the field's own onChange runs
    setTypingAt(-1);
  };

  const pieces = [];
  let last = 0;
  for (const b of bad) {
    pieces.push(text.slice(last, b.start), <span key={b.start} data-at={b.start} className="spf-bad">{b.word}</span>);
    last = b.end;
  }
  pieces.push(text.slice(last), multiline ? '\n' : '');

  return (
    <span className={`spf ${wrapClass}`}>
      <Tag {...rest} {...(check ? { spellCheck: false, 'data-gramm': 'false', 'data-gramm_editor': 'false', 'data-enable-grammarly': 'false' } : {})}
           ref={field} value={value}
           onChange={e => {
             setOpen(null); setTypingAt(e.target.selectionEnd ?? -1);
             clearTimeout(pause.current); pause.current = setTimeout(() => setTypingAt(-1), 1200);
             onChange?.(e);
           }}
           onScroll={e => { place(); onScroll?.(e); }}
           onClick={e => {
             const { selectionStart: s, selectionEnd: t } = e.target;
             const hit = s === t && bad.find(b => s >= b.start && s <= b.end);
             if (hit) show(hit);
             onClick?.(e);
           }} />
      {marked && <span ref={mirror} className="spf-mirror" aria-hidden="true">{pieces}</span>}
      {marked && (
        <span className="gsp-line" role="status">
          <span>Check spelling:</span>
          {bad.map(b => <button key={b.start} type="button" className="gsp-word" onClick={e => { e.preventDefault(); show(b); }}>{b.word}</button>)}
        </span>
      )}
      {open && <SpellPop word={open.b.word} at={open.at} dict={dict} own={own} add={add} onPick={pick} onClose={close} />}
    </span>
  );
}

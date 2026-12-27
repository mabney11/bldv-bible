// SpellPop — the box that corrects one word. `at` = where the word stands on the screen (a DOMRect).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { suggest } from '../lib/glossSpell.js';
import './GlossSpell.css';

export default function SpellPop({ word, at, dict, own, add, onPick, onAdded, onClose }) {
  const [err, setErr] = useState('');
  const ref = useRef(null);
  const options = useMemo(() => suggest(word, dict), [word, dict]);
  useEffect(() => {
    const born = performance.now();
    const away = e => {
      if (e.type === 'scroll' && performance.now() - born < 250) return;                 // the scroll that brought the word into view
      if (!ref.current?.contains(e.target)) onClose();
    };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };   // only this box closes, not the editor behind it
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc, true);
    window.addEventListener('scroll', away, true); window.addEventListener('resize', away);
    return () => {
      document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true);
      window.removeEventListener('scroll', away, true); window.removeEventListener('resize', away);
    };
  }, [onClose]);
  const addIt = async () => {
    try { await add(word); onClose(); onAdded?.(word); } catch (e) { setErr(`Not added: ${e.message}`); }
  };
  const keep = e => e.preventDefault();             // the field keeps its focus
  const up = at.bottom + 6 > window.innerHeight - 260;
  return createPortal(
    <div ref={ref} className="gsp-pop" role="dialog" aria-label={`Spelling of ${word}`} onClick={e => e.stopPropagation()}
         style={{ left: Math.max(8, Math.min(at.left, window.innerWidth - 268)), ...(up ? { bottom: window.innerHeight - at.top + 6 } : { top: at.bottom + 6 }) }}>
      {options.length === 0 && <div className="gsp-none">No suggestion for “{word}”</div>}
      {options.map(s => <button key={s} type="button" className="gsp-opt" onMouseDown={keep} onClick={() => onPick(s)}>{s}</button>)}
      {own && <button type="button" className="gsp-add" onMouseDown={keep} onClick={addIt}>Add “{word}” to my words</button>}
      {err && <div className="gsp-none">{err}</div>}
    </div>, document.body);
}

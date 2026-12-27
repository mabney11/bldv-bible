// SpellAsk — "save anyway?" when a value about to be saved still holds a word that looks misspelled (fieldy 2026-12-27: yes).
//   if (!(await spellOk(text, gloss, …))) return;        <- first thing a save does, in every editor that uses SpellField
// true = nothing wrong, or he chose to save. It never stands in the way of a save when the word list can not be loaded.
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { checkWords } from '../lib/glossSpell.js';
import { spellReady } from '../lib/useSpell.js';
import './GlossSpell.css';

let asking = false;

export async function spellOk(...texts) {
  if (asking) return false;                         // a second Enter while the question stands
  asking = true;
  try {
    const { dict, own, add } = await spellReady();
    if (!dict) return true;
    const words = [...new Set(texts.flatMap(t => checkWords(String(t ?? ''), dict, own || undefined).map(b => b.word)))];
    if (!words.length) return true;
    return await new Promise(done => {
      const box = document.body.appendChild(document.createElement('div')), root = createRoot(box), was = document.activeElement;
      root.render(<Ask words={words} add={own && add} onDone={yes => {
        root.unmount(); box.remove();
        if (!yes) was?.focus?.();
        done(yes);
      }} />);
    });
  } finally { asking = false; }
}

function Ask({ words, add, onDone }) {
  const back = useRef(null), box = useRef(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    back.current.focus();
    // the editor behind it hears no key while the question stands; Tab stays inside
    const key = e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); onDone(false); }
      if (e.key === 'Enter' && e.repeat) e.preventDefault();                               // Enter still held down from the save
      if (e.key === 'Tab') {
        const b = [...box.current.querySelectorAll('button')], i = b.indexOf(document.activeElement);
        e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const addAll = async () => {
    try { for (const w of words) await add(w); onDone(true); } catch (e) { setErr(`Not added: ${e.message}`); }
  };
  const one = words.length === 1;
  return (
    <div className="gsa-back" onPointerDown={e => { if (e.target === e.currentTarget) onDone(false); }}>
      <div ref={box} className="gsa-box" role="alertdialog" aria-modal="true" aria-labelledby="gsa-q">
        <h2 id="gsa-q">Save anyway?</h2>
        <p>{one ? 'This word looks misspelled:' : 'These words look misspelled:'} {words.map((w, i) => <span key={w}>{i > 0 && ', '}<b className="spf-bad">{w}</b></span>)}</p>
        {err && <p>{err}</p>}
        <div className="gsa-btns">
          <button ref={back} type="button" className="gsa-fix" onClick={() => onDone(false)}>Go back and fix</button>
          <button type="button" onClick={() => onDone(true)}>Save anyway</button>
          {add && <button type="button" onClick={addAll}>Add to my words and save</button>}
        </div>
      </div>
    </div>
  );
}

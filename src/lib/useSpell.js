// useSpell — the word list and his own words, loaded once and shared by every field that checks spelling
// (GlossSpell in Translation Studio, SpellField in the lexicon editors).
import { useEffect, useReducer } from 'react';
import { apiAdminSpellWords, apiAdminAddSpellWord } from './api.js';
import { makeDictionary } from './glossSpell.js';

const state = { dict: null, own: null };          // own = null: not the owner, so nothing can be added
const subs = new Set();
const tell = () => subs.forEach(f => f());
let dictP = null, ownP = null;

function load() {
  dictP ||= import('./gloss-words.txt?raw').then(m => { state.dict = makeDictionary(m.default); tell(); }).catch(() => { dictP = null; });
  ownP ||= apiAdminSpellWords().then(d => { state.own = new Set(d.words); tell(); }).catch(() => { ownP = null; });
}

async function add(word) {
  state.own = new Set((await apiAdminAddSpellWord(word)).words);
  tell();
}

/** The word list and his words, once both are here (or could not be had). */
export async function spellReady() {
  load();
  await Promise.all([dictP, ownP]);
  return { ...state, add };
}

export function useSpell(on = true) {
  const [, again] = useReducer(n => n + 1, 0);
  useEffect(() => {
    if (!on) return;
    subs.add(again); load();
    if (state.dict || state.own) again();
    return () => { subs.delete(again); };
  }, [on]);
  return { dict: on ? state.dict : null, own: state.own, add };
}

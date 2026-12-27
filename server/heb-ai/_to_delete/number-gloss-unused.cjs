'use strict';
/**
 * number-gloss.cjs — a homographs.json entry keyed by the Strong's number ALONE ("H6440": "face/presence/surface").
 * ONE rule, used by the word chips (server.js glossChip) and the reading text (merge-modforms mechHead); the Root page's
 * Definition reads the same key (gloss-resolver.cjs). (fieldy 2026-12-27: "things should be consistent everywhere" — the
 * chips skipped this key, so H6440 read "face" on a word and "face / presence / surface" in the sentence above it.)
 *   - never a grammar number (H9003 "in" read "within him" before its own [you] / [them] chip)
 *   - an entry that only repeats the word's transliteration ("Alahayam", "Raqayai (Firmament)") is held back: his lexicon
 *     says it in English ("God", "Firmament"). `last` returns it anyway, for a word with nothing else.
 */
const letters = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
function numberGloss(homographs, sn, translits = [], { last = false } = {}) {
    const n = sn ? 'H' + String(sn).replace(/^H+/, '') : '';
    if (!n || /^H9\d{3}$/.test(n)) return '';
    const g = homographs && homographs[n];
    if (typeof g !== 'string' || !g.trim()) return '';
    if (last) return g;
    const own = new Set(translits.map(letters).filter(Boolean));
    const said = g.replace(/\[[^\]]*\]|\([^()]*\)/g, ' ').split('/').map(letters).filter(Boolean);
    return said.length && said.every(x => own.has(x)) ? '' : g;
}
module.exports = { numberGloss };

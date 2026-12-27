'use strict';
/**
 * word-gloss.cjs — THE GLOSS OF A WORD, one rule for every display (fieldy 2026-12-27: "things should be consistent
 * everywhere"): the word chips (server.js glossChip: reader, Parallel, verse page, Roots, Surfaces, Gloss Studio) and the
 * reading text (merge-modforms mechHead). Never write a second copy of this order.
 *
 * His entries, most specific first:
 *   1. homographs  <letters>_H<number>        letters = the chip's, its true root, the Strong's own root
 *   2. homographs  <letters>_preposition …    particles only
 *   3. homographs  <letters>
 *   4. homographs  H<number>                  never a grammar number (H9003 "in" read "within him" before its own [them]);
 *                                             held back when it only repeats the transliteration ("Alahayam", "Raqayai
 *                                             (Firmament)"): his lexicon says it in English
 *   5. lexicon, then hebrew-extra, by the root the STRONG'S names; then by the written letters, unless those letters are
 *      another number's root (𐤉𐤅𐤎𐤐 H3254 "again" is not Joseph, 𐤔𐤀𐤅𐤋 H7592 "ask" is not Sheol)
 *   6. homographs  <letters>_noun / _verb / _qal / _noun_feminine …  (by the word's own tags, most specific first)
 *   7. the H<number> entry held back in 4
 * '' = nothing of his: the caller shows the placeholder.
 */
const POS_LONG = { prep: 'preposition', conj: 'conjunction', art: 'article', nega: 'negative', inrg: 'interrogative' };
const PDP = { verb: 'verb', subs: 'noun', adjv: 'adjective', prep: 'preposition', conj: 'conjunction', art: 'article', prde: 'demonstrative pronoun',
    prps: 'personal pronoun', prin: 'interrogative pronoun', nmpr: 'proper noun', advb: 'adverb', nega: 'negative', intj: 'interjection', inrg: 'interrogative' };
const VS = { qal: 'qal', nif: 'nifal', piel: 'piel', pual: 'pual', hif: 'hifil', hof: 'hofal', hit: 'hitpael', hsht: 'hishtaphel', htpo: 'hitpolel', poel: 'poel', polel: 'polel' };
const VT = { perf: 'perfect', impf: 'imperfect', wayq: 'wayyiqtol', impv: 'imperative', infc: 'infinitive construct', infa: 'infinitive absolute', ptca: 'participle active', ptcp: 'participle passive' };
const GN = { m: 'masculine', f: 'feminine' }, NU = { sg: 'singular', pl: 'plural', du: 'dual' }, ST = { a: 'absolute', c: 'construct' };
/** the endings a tagged word answers to, most specific first (server.js parseHebrewData's homograph tiers) */
function tagEndings(pos, morph) {
    const t = {};
    for (const x of String(morph || '').split('|')) { const [k, v] = x.split('='); if (v) t[k] = v; }
    const p = PDP[t.pdp] || PDP[pos], sp = PDP[pos], vs = VS[t.vs], vt = VT[t.vt], g = GN[t.gn], n = NU[t.nu], st = ST[t.st];
    return [p && g && n && `${p}_${g}_${n}`, p && g && `${p}_${g}`, p && n && `${p}_${n}`, p && st && `${p}_${st}`,
        vs && vt && `${vs}_${vt}`, vs, vt, p, sp !== p && sp].filter(Boolean);
}
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
const normSN = sn => (sn ? 'H' + String(sn).replace(/^H+/, '') : '');
const isGrammar = sn => /^H9\d{3}$/.test(sn);

const _owners = new WeakMap();
function ownersOf(roots) {
    let m = _owners.get(roots);
    if (!m) { m = new Map(); for (const [sn, r] of Object.entries(roots)) if (r) { if (!m.has(r)) m.set(r, new Set()); m.get(r).add(sn); } _owners.set(roots, m); }
    return m;
}

/** files = { homographs, lexicon, hebExtra, roots }; word = { sn, pos, morph, paleo, trueRoot, translits } -> { text, src } */
function wordGloss({ homographs = {}, lexicon = {}, hebExtra = {}, roots = {} }, { sn, pos, morph, paleo, trueRoot, translits = [] }) {
    const n = normSN(sn), root = n && !isGrammar(n) ? (roots[n] || roots[n.replace(/[a-z]$/, '')] || '') : '';
    const has = g => typeof g === 'string' && g.trim() !== '';
    const keys = [...new Set([paleo, trueRoot, root].filter(Boolean))];
    if (n) for (const k of keys) for (const s of new Set([n, n.replace(/[a-z]$/, '')])) if (has(homographs[`${k}_${s}`])) return { text: homographs[`${k}_${s}`], src: 'homograph' };
    const pl = POS_LONG[pos];
    if (pl) for (const k of keys) if (has(homographs[`${k}_${pl}`])) return { text: homographs[`${k}_${pl}`], src: 'homograph' };
    if (pos === 'inrg' && [...(paleo || '')].length === 1) return { text: '', src: 'none' };   // the question 𐤄 is never the article's "The"
    if (has(homographs[paleo])) return { text: homographs[paleo], src: 'homograph' };
    const byNumber = n && !isGrammar(n) && has(homographs[n]) ? homographs[n] : '';
    if (byNumber) {
        const own = new Set(translits.map(plain).filter(Boolean));
        const said = byNumber.replace(/\[[^\]]*\]|\([^()]*\)/g, ' ').split('/').map(plain).filter(Boolean);
        if (!(said.length && said.every(x => own.has(x)))) return { text: byNumber, src: 'homograph' };
    }
    const own = ownersOf(roots);
    const spellings = [root, ...[paleo, trueRoot].filter(k => k && k !== root && !(root && own.has(k)))].filter(Boolean);
    for (const k of new Set(spellings)) {
        if (has(lexicon[k])) return { text: lexicon[k], src: 'lexicon' };
        if (has(hebExtra[k])) return { text: hebExtra[k], src: 'heb-extra' };
    }
    for (const e of tagEndings(pos, morph)) for (const k of new Set(spellings)) if (has(homographs[`${k}_${e}`])) return { text: homographs[`${k}_${e}`], src: 'homograph' };
    return byNumber ? { text: byNumber, src: 'homograph' } : { text: '', src: 'none' };
}
module.exports = { wordGloss, isGrammar, normSN };

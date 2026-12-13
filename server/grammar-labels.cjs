// grammar-labels.cjs — ONE copy, used by build-surface-index.js (every baked surface, BHS and HEB) and server.js (live parse).
// fieldy 2026-12-12: "I need all modifications to be correct otherwise how can I look at it as a source of truth" / "yes lets
// fix the labels -- i see my earlier mistake". REPLACES the one-letter-one-meaning labels (applyFlatLabels) wherever the
// word carries the Masoretic tags (BHS morph; HEB-edition words carry the tags of the BHS word they were read as):
// a chip says what the TAGS say that letter does in THIS word. Runs after applyFlatLabels and before aramaicLabels (the
// Aramaic rules of 2026-12-12 still have the last word). A word with no tags keeps its letter labels.
//   prefix of a verb (𐤉 𐤕 𐤀 𐤍)      = the whole subject: He/it, She/it, They, They (f), You, You (f), You all, You all (f), I, We
//   ending of a verb after such a prefix = what the prefix leaves: Plural / Plural (f) / Feminine
//   ending of a verb with no prefix (perfect, imperative) = the whole subject
//   cohortative 𐤄 = Let me / Let us;  a pronoun suffix on a verb or preposition = the object (Him, Her, Them, Me, Us, You …)
//   a pronoun suffix on a noun / participle / infinitive = the owner (His, Her, Their, My, Our, Your …)
//   noun endings = Plural / Plural (f) / Dual / Feminine / Plural · of (construct); any ending of an infinitive = Infinitive
//   𐤄 on the long pronoun hemmah = Emphatic (H1992 "or prolonged hemmah")
//   a letter that is the word's own (the 𐤉 of 𐤀𐤋𐤉𐤅 "to him", the 𐤄 of a masculine qasheh, an ending inside a name) is
//   `partOfWord`, css 'nme-own': no label, drawn in the root's colour (morphColors.css), not listed as a modification;
//   still an ending for spelling (lowercase) and never re-glossed. Its letters are never changed.
'use strict';
const SUBJ = { 'p3m sg': 'He/it', 'p3f sg': 'She/it', 'p3m pl': 'They', 'p3f pl': 'They (f)', 'p3unknown pl': 'They',
  'p2m sg': 'You', 'p2f sg': 'You (f)', 'p2m pl': 'You all', 'p2f pl': 'You all (f)', 'p2unknown pl': 'You all' };
const POSS = { '3ms': 'His', '3fs': 'Her', '3mp': 'Their', '3fp': 'Their (f)', '1cs': 'My', '1cp': 'Our',
  '2ms': 'Your', '2fs': 'Your (f)', '2mp': 'Your (pl)', '2fp': 'Your (f pl)' };
const OBJ = { '3ms': 'Him', '3fs': 'Her', '3mp': 'Them', '3fp': 'Them (f)', '1cs': 'Me', '1cp': 'Us',
  '2ms': 'You', '2fs': 'You (f)', '2mp': 'You all', '2fp': 'You all (f)' };
const PREFIX_VT = new Set(['impf', 'wayq', 'juss', 'coho']);
const OBJ_POS = new Set(['verb', 'prep', 'nega', 'prde', 'advb', 'intj', 'inrg', 'conj', 'prin']);
const PARTICLE_OWN = new Set(['prep', 'nmpr', 'advb', 'inrg', 'intj', 'nega', 'prde', 'conj', 'prin']);   // an ending chip on these is the word's own spelling
function subject(t) {
  if (t.ps === 'p1') return t.nu === 'pl' ? 'We' : 'I';
  return SUBJ[`${t.ps}${t.gn || 'unknown'} ${t.nu === 'du' ? 'pl' : t.nu}`] || SUBJ[`${t.ps}m ${t.nu}`] || null;
}
function parseTags(pos, morph, sn) {
  const t = { pos: pos || '' , sn };
  for (const kv of String(morph || '').split('|')) { const k = kv.indexOf('='); if (k > 0) t[kv.slice(0, k)] = kv.slice(k + 1); }
  if (!t.pos && t.sp) t.pos = t.sp;
  return t;
}
const has = v => v && v !== 'absent' && v !== '-';
// comps: the components of ONE token (or a block; grouped by token_ordinal). tagsOf(rootComp) -> tags object or null.
function grammarLabels(comps, tagsOf) {
  if (!comps || !comps.length) return 0;
  let changed = 0;
  const byTok = new Map();
  comps.forEach((c, i) => { const k = c && c.token_ordinal !== undefined ? c.token_ordinal : 0; (byTok.get(k) || byTok.set(k, []).get(k)).push(i); });
  for (const idx of byTok.values()) {
    let r = idx.find(i => comps[i] && Object.prototype.hasOwnProperty.call(comps[i], 'lemmaTranslit'));
    if (r === undefined) r = idx.find(i => comps[i] && /^(root|mod-(nmpr|prps|prep|advb|inrg|intj|nega|prde|conj|prin))$/.test(comps[i].css || ''));
    if (r === undefined) continue;
    const t = tagsOf(comps[r]);
    if (!t || !t.pos || !(t.sp || t.vt || t.prs || t.gn || t.nu || t.pos === 'prps')) continue;
    const pos = t.pos, vt = t.vt || '', verbFinite = pos === 'verb' && !/^(ptc|inf)/.test(vt);
    const infin = pos === 'verb' && /^inf/.test(vt);
    const hasPfm = idx.some(i => i < r && comps[i] && /^pfm-/.test(comps[i].css || '') && comps[i].css !== 'pfm-ptcp');
    const prsChip = idx.some(i => i > r && comps[i] && /^prs-/.test(comps[i].css || ''));
    const lastIdx = Math.max(...idx.filter(i => comps[i] && comps[i].paleo && !comps[i].isMark));
    const pron = has(t.prs) ? (OBJ_POS.has(pos) && !(pos === 'verb' && !verbFinite) ? OBJ : POSS)[t.prs] : null;
    for (const i of idx) {
      const c = comps[i];
      if (i === r || !c || c.isMark || !c.paleo) continue;
      const css = c.css || '', p = c.paleo;
      if (/^mod-/.test(css) || /^vbs-/.test(css) || /^uvf-/.test(css)) continue;   // particles, stem letters, Emphatic/Toward keep theirs
      let label = null, own = false;
      if (i < r) {
        if (css === 'pfm-ptcp' || !/^pfm-/.test(css) || pos !== 'verb') continue;
        label = subject(t);
      } else if (/^prs-/.test(css)) {
        if (!has(t.prs)) continue;   // hinneni etc. (no tag) keep their label
        label = pron;
      } else if (pos === 'prps' || /^H199[24]$/.test(String(t.sn || ''))) {   // hemmah also tagged as a demonstrative (prde)
        label = p === '𐤄' ? 'Emphatic' : (p === '𐤌' || p === '𐤍') ? 'Plural' : p === '𐤉' ? 'Feminine' : null;
      } else if (PARTICLE_OWN.has(pos)) {
        own = true;
      } else if (infin) {
        label = 'Infinitive';
      } else if (pos === 'verb' && verbFinite) {
        if (vt === 'coho' && p === '𐤄') label = t.nu === 'pl' ? 'Let us' : 'Let me';
        else if (hasPfm && PREFIX_VT.has(vt) && p === '𐤄') label = 'Emphatic';   // 𐤀𐤁𐤀𐤄 "I will come": the lengthening 𐤄
        else if (hasPfm && PREFIX_VT.has(vt)) label = t.nu === 'pl' || t.nu === 'du' ? (t.gn === 'f' ? 'Plural (f)' : 'Plural') : (t.gn === 'f' ? 'Feminine' : null);
        else label = t.ps === 'p3' && t.nu === 'sg' && t.gn === 'f' ? 'She' : subject(t);
      } else if (/^(subs|adjv|verb)$/.test(pos)) {   // nouns, adjectives, participles
        const pl = t.nu === 'pl', du = t.nu === 'du';
        if (t.st === 'd' && (pl || du)) label = 'Plural';
        else if (css === 'nme-j' || p === '𐤉') {
          if (has(t.prs)) { if (pl || du) label = 'Plural'; else own = true; }   // 𐤀𐤁𐤉𐤅 "his father": the construct spelling
          else if (t.st === 'c') label = pl || du ? 'Plural · of' : 'Of';      // 𐤀𐤁𐤉 "father of"
          else if (pl || du) label = 'Plural';
        }
        else if (du && /𐤌$/.test(p)) label = 'Dual';
        else if (pl) label = t.gn === 'f' || /𐤅𐤕|^𐤕/.test(p) && t.gn !== 'm' ? 'Plural (f)' : 'Plural';
        else if (t.gn === 'f') label = 'Feminine';
        else if (t.gn === 'm' && (p === '𐤄' || p === '𐤕')) own = true;
        if (label && p.length > 1 && /𐤅𐤕𐤉$/.test(p) && t.st === 'c') label = label + ' · of';
      }
      // the word's last chip also carries the pronoun suffix when no chip of its own does (𐤕𐤉 "my …" on a feminine noun)
      if (label && i === lastIdx && pron && !prsChip && !/^prs-/.test(css) && pos !== 'prps' && label !== pron) label = `${label} · ${pron}`;
      // a verb's 𐤉 standing before its ending is the root's own last letter (𐤀𐤁𐤄 written 𐤀𐤁𐤉 in 𐤀𐤁𐤉𐤕𐤉 "I was willing")
      // or the stem's vowel letter (𐤄𐤁𐤀𐤉𐤕𐤉) — not a second "I"
      if (!own && i > r && pos === 'verb' && p === '𐤉' && !/^prs-/.test(css) &&
          idx.some(j => j > i && comps[j] && comps[j].paleo && !comps[j].isMark && !/^(prs-|mod-)/.test(comps[j].css || ''))) own = true;
      if (own) {
        if (c.css !== 'nme-own' || c.translation) { c.css = 'nme-own'; c.partOfWord = true; c.translation = ''; changed++; }
        continue;
      }
      if (!label) continue;
      // a chip that only carries on the ending before it (𐤅𐤕 + 𐤉 + 𐤍𐤅 "our fathers": the 𐤉 is the plural going on
      // into the suffix) keeps its colour and is not labelled twice
      const prev = idx.filter(j => j > r && j < i && comps[j] && comps[j].paleo && comps[j].css !== 'nme-own').pop();
      if (prev !== undefined && comps[prev].translation === `[${label}]`) {
        if (c.translation !== '') { c.translation = ''; c.continues = true; changed++; }
        continue;
      }
      if (c.translation !== `[${label}]`) { c.translation = `[${label}]`; delete c.partOfWord; delete c.continues; changed++; }
    }
  }
  return changed;
}
// An HEB-edition word carries the tags of the BHS word it was read as, which may be another form of it (𐤑𐤃𐤒𐤕𐤊𐤌 "your (pl)
// righteousness" holding the tags of 𐤑𐤃𐤒𐤕𐤊 "your"). Its labels change only when its chips agree with those tags: no label
// twice, no chip after the pronoun suffix, no ending on a 3ms perfect. Returns the number of chips changed, or -1 (left as is).
function grammarLabelsChecked(comps, t) {
  const trial = JSON.parse(JSON.stringify(comps));
  const n = grammarLabels(trial, () => t);
  if (!n) return 0;
  const labs = trial.filter(c => c && /^\[/.test(c.translation || '') && !/^mod-/.test(c.css || '')).map(c => c.translation);
  if (new Set(labs).size !== labs.length) return -1;
  const pi = trial.findIndex(c => c && /^prs-/.test(c.css || ''));
  if (pi >= 0 && trial.slice(pi + 1).some(c => c && c.paleo && !c.isMark && c.css !== 'nme-own')) return -1;
  const r = trial.findIndex(c => c && Object.prototype.hasOwnProperty.call(c, 'lemmaTranslit'));
  if (t.pos === 'verb' && /^(perf|weqt)$/.test(t.vt || '') && t.ps === 'p3' && t.nu === 'sg' && t.gn !== 'f' &&
      trial.some((c, i) => i > r && c && c.paleo && !c.isMark && !/^(prs-|mod-|uvf-)/.test(c.css || '') && c.css !== 'nme-own')) return -1;
  comps.splice(0, comps.length, ...trial);
  return n;
}
module.exports = { grammarLabels, grammarLabelsChecked, parseTags };

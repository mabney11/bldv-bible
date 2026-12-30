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
// NOTHING IS DROPPED (fieldy 2026-12-30: "Nothing should be dropped -- that's supposed to be a fact in my app" / "fix all issues
// that may cause me to misread text"; found on 1 Thess 4:17 𐤍𐤋𐤒𐤇 "we [passive] take", read "we take"):
//   stemChips(): a verb whose stem is not written with a letter of its own still says its stem, as a chip with NO letters
//     (the way the Hiphil participle has since 2026-09-21): Niphal [Passive]; Hiphil [Causing]; Hophal [Causing] + [Passive];
//     Pual / passive Qal [Passive]. The Niphal's written 𐤄 (𐤄𐤋𐤒𐤇, imperative / infinitive) is [Passive], never [Causing].
//     Piel is not marked: Hebrew does not write it and no one English word is true of all of it.
//   particlePronoun(): 𐤀𐤉𐤍 𐤉𐤔 𐤏𐤅𐤃 𐤄𐤍 𐤀𐤉 carry their pronoun in the letters but not in the tags: 𐤀𐤉𐤍𐤍𐤅 "he is not" was "[Our]".
//   notPronoun(): the tags say the word has NO pronoun (prs=absent) or it is a name: the 𐤅 of 𐤉𐤊𐤅 "they struck" is Plural, of
//     𐤉𐤔𐤕𐤇𐤅 "he bowed down" and 𐤉𐤓𐤌𐤉𐤄𐤅 "Jeremiah" the word's own letter — none of them is "[His]".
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
const lettered = c => !!(c && c.paleo && !c.isMark);
const PASSIVE = new Set(['nif', 'pual', 'qpas', 'poal', 'polp']);
/** Adds the stem a verb does not write (see above). r = the root's place in comps. Returns the chips added or changed. */
function stemChips(comps, r, vs) {
  const root = comps[r]; if (!root) return 0;
  const tok = root.token_ordinal, mine = c => c && c.token_ordinal === tok;
  const at = css => { for (let i = r - 1; i >= 0; i--) if (mine(comps[i]) && comps[i].css === css) return i; return -1; };
  let n = 0;
  const add = (css, label) => {
    const i = comps.indexOf(root);
    comps.splice(i, 0, { paleo: '', translit: '', translation: `[${label}]`, css, ...(tok !== undefined ? { token_ordinal: tok } : {}) }); n++;
  };
  if (PASSIVE.has(vs)) {
    if (at('vbs-nif') >= 0) return 0;
    const h = at('vbs-hif');
    if (h >= 0) { comps[h].css = 'vbs-nif'; comps[h].translation = '[Passive]'; return 1; }
    add('vbs-nif', 'Passive');
  } else if (vs === 'hif') {
    if (at('vbs-hif') < 0) add('vbs-hif', 'Causing');
  } else if (vs === 'hof') {
    if (at('vbs-hif') < 0) add('vbs-hif', 'Causing');
    r = comps.indexOf(root);
    if (at('vbs-nif') < 0) add('vbs-nif', 'Passive');
  }
  return n;
}
/** The place of the word's head among idx, or undefined. */
function headAt(comps, idx) {
  let r = idx.find(i => comps[i] && Object.prototype.hasOwnProperty.call(comps[i], 'lemmaTranslit'));
  if (r === undefined) r = idx.find(i => comps[i] && /^(root|mod-(nmpr|prps|prep|advb|inrg|intj|nega|prde|conj|prin))$/.test(comps[i].css || ''));
  return r;
}
const baseSN = sn => { const m = /(\d+)/.exec(String(sn || '')); return m ? 'H' + m[1] : ''; };
const OWN_ENDING = new Set(['H3162', 'H6311', 'H2090']);              // 𐤉𐤇𐤃𐤅 "together", 𐤐𐤅 "here", 𐤆𐤅 "this": the word itself
const PARTICLE_SN = new Set(['H335', 'H346', 'H369', 'H383', 'H578', 'H854', 'H2005', 'H2009', 'H2013', 'H2090', 'H3162', 'H3426', 'H5750', 'H6311']);
const NUN_IS_HIM = new Set(['H369', 'H3426', 'H5750']);               // 𐤀𐤉𐤍𐤍𐤅 𐤉𐤔𐤍𐤅 𐤏𐤅𐤃𐤍𐤅: "him", checked verse by verse (one "us": WHERE)
/** A pronoun chip on a particle whose tags do not mention one: { css, label } | { own: true }. */
function particlePronoun(comps, i, t) {
  const c = comps[i], p = c.paleo, sn = baseSN(t.sn);
  if (!PARTICLE_SN.has(sn)) return null;                              // any other word is not read here (HEB words can hold a wrong number)
  const last = !comps.slice(i + 1).some(lettered);
  if (sn === 'H6311' && /𐤐𐤄𐤅$/u.test(t.word || '')) return null;      // 𐤐𐤄𐤅 "his mouth" holding the number of 𐤐𐤅 "here"
  if (OWN_ENDING.has(sn)) return p === '𐤅' && last ? { own: true } : null;
  if (/^(H578|H2013)$/.test(sn) && !(p === '𐤅' && last)) return null;
  if (p === '𐤉' && sn !== 'H5750') return null;                       // "me" on these is written 𐤍𐤉
  if (sn === 'H578') return { css: 'vbe-3mp', label: 'They' };        // 𐤀𐤍𐤅 "they mourn", tagged as an adverb
  if (sn === 'H2013') return { css: 'vbe-2mp', label: 'You all' };    // 𐤄𐤎𐤅 "be still, you all", tagged as an interjection
  let pr = (c.css || '').slice(4);
  if (t.suf) pr = t.suf;                                              // decided for this one verse (WHERE)
  else if (p === '𐤍𐤅' && NUN_IS_HIM.has(sn)) pr = '3ms';
  else if (/^H(383|854)$/.test(sn) && comps[i + 1] && comps[i + 1].paleo === '𐤅𐤍') pr = '2mp';
  else if (p === '𐤅' && comps[i - 1] && comps[i - 1].paleo === '𐤌' && sn === 'H369') pr = '3mp';   // 𐤀𐤉𐤍𐤌𐤅 "they are not"
  return OBJ[pr] ? { css: 'prs-' + pr, label: OBJ[pr] } : null;
}
/** A chip cut as a pronoun on a word that has none: what it is instead, { css, label } | { own: true } | null (leave it). */
function notPronoun(comps, idx, i, r, t, hasPfm) {
  const c = comps[i], p = c.paleo, pl = t.nu === 'pl' || t.nu === 'du', root = comps[r];
  const later = idx.some(j => j > i && lettered(comps[j]) && !/^mod-/.test(comps[j].css || ''));
  const weak = /[𐤄𐤀]$/u.test(root.true_root || root.paleo || '');
  if (t.pos === 'nmpr') return p === '𐤊' ? null : { own: true };       // Ezekiel 27:11 𐤇𐤉𐤋𐤊 is "your army", tagged as a name
  if (t.pos === 'prps') return { css: 'nme-jm', label: 'Plural' };    // 𐤀𐤕𐤍
  if (t.pos === 'verb' && !/^(ptc|inf)/.test(t.vt || '')) {
    if (later) return { own: true };                                  // 𐤎𐤁𐤅𐤕𐤉, 𐤉𐤔𐤕𐤇𐤅𐤅: the letter that joins root and ending
    if (pl && (p === '𐤅' || p === '𐤍')) {
      if (hasPfm) return { css: t.ps === 'p2' ? 'vbe-2mp' : 'vbe-3mp', label: t.gn === 'f' ? 'Plural (f)' : 'Plural' };
      if (t.ps === 'p1' && !/𐤍$/u.test(root.paleo || '')) return { css: 'vbe-3mp', label: 'They' };   // Numbers 11:21 𐤅𐤀𐤊𐤋𐤅 "they shall eat", tagged "we": "we" ends 𐤍𐤅
      const s = subject(t);
      return s ? { css: t.ps === 'p1' ? 'vbe-1cp' : t.ps === 'p2' ? (t.gn === 'f' ? 'vbe-2fp' : 'vbe-2mp') : 'vbe-3mp', label: s } : null;
    }
    if (p === '𐤍') return { own: true };                              // 𐤔𐤀𐤍𐤍, 𐤉𐤔𐤊𐤍𐤍: the root's letter written twice
    return weak ? { own: true } : (OBJ[(c.css || '').slice(4)] ? { css: c.css, label: OBJ[c.css.slice(4)] } : null);   // 𐤉𐤀𐤄𐤁𐤅 "he loved him"
  }
  if (p === '𐤍' && pl && !later) return t.gn === 'f' ? { css: 'nme-wt', label: 'Plural (f)' } : { css: 'nme-jm', label: 'Plural' };
  if (t.st === 'c' && baseSN(t.sn) === 'H2416') return { css: 'nme-j', label: 'Of' };   // 𐤇𐤉𐤕𐤅 𐤀𐤓𐤑 "beast of the earth"
  return { own: true };
}
/** One place whose pronoun differs from every other place of the same spelling ("book|chapter|verse|ordinal" in tokens_bhs).
 *  Added to that row's tags as suf=…, so the word has a reading (a row in the index) of its own. */
const WHERE = { '24|44|16|10': '1cp' };                               // Jeremiah 44:16 𐤀𐤉𐤍𐤍𐤅 𐤔𐤌𐤏𐤉𐤌 "we will not hearken"
/** Pronoun tags corrected place by place (lexicon/bhs-pronoun-fixes.json: "to you" said to a man tagged feminine, "from him" tagged "from us"). */
let FIXES = null;
function pronounFixes() {
  if (!FIXES) { try { FIXES = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'lexicon', 'bhs-pronoun-fixes.json'), 'utf8')).fixes || {}; } catch { FIXES = {}; } }
  return FIXES;
}
function placeMorph(morph, b, c, v, o, word) {
  const k = `${b}|${c}|${v}|${o}`, w = WHERE[k]; if (w) return /\|suf=/.test(morph || '') ? morph : `${morph || ''}|suf=${w}`;
  const f = pronounFixes()[k];
  // 𐤌𐤌𐤍𐤅, 𐤍𐤏𐤁𐤃𐤍𐤅 "him": the parser writes the ending's letters from the tag, and 3ms would write 𐤅 without the 𐤍 — so the tag
  // that gives the written letters stays and suf= says who it is
  if (f && f[1] === '1cp' && f[2] === '3ms' && (word === undefined || word === f[0])) return /\|suf=/.test(morph || '') ? morph : `${morph}|suf=3ms`;
  return f && (word === undefined || word === f[0]) ? String(morph || '').replace(`prs=${f[1]}`, `prs=${f[2]}`) : morph;
}
// comps: the components of ONE token (or a block; grouped by token_ordinal). tagsOf(rootComp) -> tags object or null.
// opts.heb: an HEB-edition word holding borrowed tags — the builder decides its stem (and whether "no pronoun" is true of it: opts.bare) itself.
function grammarLabels(comps, tagsOf, opts = {}) {
  if (!comps || !comps.length) return 0;
  let changed = 0;
  if (!opts.heb) {
    const heads = new Map();
    comps.forEach((c, i) => { const k = c && c.token_ordinal !== undefined ? c.token_ordinal : 0; (heads.get(k) || heads.set(k, []).get(k)).push(i); });
    const todo = [];
    for (const idx of heads.values()) { const r = headAt(comps, idx); if (r !== undefined) { const t = tagsOf(comps[r]); if (t && t.pos === 'verb' && t.vs) todo.push([comps[r], t.vs]); } }
    for (const [root, vs] of todo) changed += stemChips(comps, comps.indexOf(root), vs);
  }
  const byTok = new Map();
  comps.forEach((c, i) => { const k = c && c.token_ordinal !== undefined ? c.token_ordinal : 0; (byTok.get(k) || byTok.set(k, []).get(k)).push(i); });
  for (const idx of byTok.values()) {
    const r = headAt(comps, idx);
    if (r === undefined) continue;
    const t = tagsOf(comps[r]);
    if (!t || !t.pos || !(t.sp || t.vt || t.prs || t.gn || t.nu || t.pos === 'prps')) continue;
    const pos = t.pos, vt = t.vt || '', verbFinite = pos === 'verb' && !/^(ptc|inf)/.test(vt);
    const infin = pos === 'verb' && /^inf/.test(vt);
    const hasPfm = idx.some(i => i < r && comps[i] && /^pfm-/.test(comps[i].css || '') && comps[i].css !== 'pfm-ptcp');
    const prsChip = idx.some(i => i > r && comps[i] && /^prs-/.test(comps[i].css || ''));
    const lastIdx = Math.max(...idx.filter(i => comps[i] && comps[i].paleo && !comps[i].isMark));
    const pron = has(t.prs) ? (OBJ_POS.has(pos) && !(pos === 'verb' && !verbFinite) ? OBJ : POSS)[t.suf || t.prs] : null;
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
        if (!has(t.prs)) {
          const none = t.prs === 'absent' || pos === 'nmpr';
          if (none && opts.heb && !(opts.bare && (p === '𐤅' || p === '𐤍'))) continue;
          const d = none ? notPronoun(comps, idx, i, r, t, hasPfm) : /^(nega|prde|advb|intj|inrg)$/.test(pos) ? particlePronoun(comps, i, t) : null;
          if (!d) continue;
          if (d.own) own = true; else { label = d.label; if (c.css !== d.css) { c.css = d.css; changed++; } }
        } else { label = pron; if (t.suf && p === '𐤍𐤅' && c.css !== 'prs-' + t.suf) { c.css = 'prs-' + t.suf; changed++; } }
      } else if (pos === 'prps' || /^H199[24]$/.test(String(t.sn || ''))) {   // hemmah also tagged as a demonstrative (prde)
        label = p === '𐤄' ? 'Emphatic' : (p === '𐤌' || p === '𐤍') ? 'Plural' : p === '𐤉' ? 'Feminine' : null;
      } else if (PARTICLE_OWN.has(pos)) {
        own = true;
      } else if (infin) {
        if (css === 'nme-own') own = true; else label = 'Infinitive';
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
function grammarLabelsChecked(comps, t, opts = {}) {
  const trial = JSON.parse(JSON.stringify(comps));
  const n = grammarLabels(trial, () => t, { ...opts, heb: true });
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
module.exports = { grammarLabels, grammarLabelsChecked, parseTags, stemChips, headAt, placeMorph, pronounFixes, WHERE, OBJ, POSS };

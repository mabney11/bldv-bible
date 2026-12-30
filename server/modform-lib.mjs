// modform-lib.mjs — the reading text's MODIFICATION FORMS (fieldy, 2026-10-01).
//
// "I wonder if we can introduce modifications into my translated texts so my translated
//  text would get 'NaAyashahayam (Woman [emphatic plural]) .. NaAkal (we will eat)
//  lachamanaw (our own bread)' — perhaps the existing filler text can be shifted into
//  their corresponding modification glosses … BaYawam (In that day), Yahawah tzamach
//  (branch) LaTzabay (will be beautiful) … lets do this from Gen 3 onward throughout the
//  corpus. I like that my chapters 1 and 2 ease readers into this Hebrew oriented bible."
// His choice when asked: the gloss is the English phrase, with a [label] only for a
// modification no English word in it expresses; his saved verses are MERGED (his wording
// kept, the word upgraded, small variations allowed).
//
// THIS REPLACES, from Genesis 3 on, the 2026-07-27 rule "reading text = bare Strong's
// root" (CLAUDE.md "Two display surfaces"). Genesis 1-2 keep the bare-root form.
//
// A WORD here is what the Parallel chips draw as one block: the token's components, with
// BHS's separate proclitic rows (𐤅 𐤁 𐤋 𐤊 𐤌 𐤄 𐤔, H9000-H9009) folded into the next word.
// Its FORM is the block transliterated as one word (final-letter rule), capital at every
// morpheme boundary before the root, suffixes lowercase — the chip spelling
// (NaAyashahayam, BaYawam, Lachamanaw).
import ML from './modifier-labels.cjs';   // his wording for the modifications
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
const NAME_ENG = new Set(), NAME_TR = new Set(), NAME_BY_TR = new Map();
/** A name's English (word-map.json, apply-web-strongs' own list): "dawad" -> "David". */
export const isNameTr = tr => NAME_TR.has(String(tr || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''));
export const nameEnglish = tr => NAME_BY_TR.get(String(tr || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')) || '';
let ROOTS = {};
import { fileURLToPath, pathToFileURL } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let CHAR_MAP = null;
export async function loadCharMap() {
  if (CHAR_MAP) return CHAR_MAP;
  const p = ['../src/lib/books.js', './vendor/books.js', './src/lib/books.js'].map(x => path.join(__dirname, x)).find(existsSync);
  if (!p) throw new Error('modform-lib: books.js not found');
  CHAR_MAP = (await import(pathToFileURL(p).href)).CHAR_MAP;
  // NAMES are never merged (Josephus "Yawasap (Joseph)" became "WaYaYawasap (and Joseph)"
  // — the HEB word carried no name tag, and the name gate then saw a bare "Joseph").
  // word-map.json is apply-web-strongs' own list of every name it rendered.
  try {
    const wm = JSON.parse(readFileSync(path.join(__dirname, 'word-map.json'), 'utf8'));
    for (const k of ['names', 'peoples', 'divine']) for (const [eng, tr] of Object.entries(wm[k] || {})) {
      NAME_ENG.add(String(eng).toLowerCase()); const n = String(tr).toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''); NAME_TR.add(n);
      if (k !== 'divine' && !NAME_BY_TR.has(n) && /^[A-Za-z]/.test(eng) && !/[’']s$/.test(eng)) NAME_BY_TR.set(n, String(eng).replace(/^./, c => c.toUpperCase()));
    }
  } catch { /* no word-map.json: names are still skipped when the HEB word is tagged mod-nmpr */ }
  // each Strong's number's root, the spelling the render's "word (gloss)" pairs are written in
  // (render-corpus glosses by Strong's root: "yalad (begat)" stands for HEB הוֹלִיד, whose
  // own root block reads differently) — so a pair finds its word by either spelling
  try { ROOTS = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'strongs-roots.json'), 'utf8')); } catch { ROOTS = {}; }
  return CHAR_MAP;
}

// ── READING-FORM RULES (fieldy, 2026-10-03) ──────────────────────────────────────────────
// "corpus wide i want 'our father' to be 'Abanaw' - not 'Abayanaw' which means 'my&our' the
// my particle is a token that does not add context." Then, shown the 𐤉 kept as a silent
// letter: "i want the yod removed from the tokens for the word, not just the
// transliteraton. The letters need to be 𐤀𐤁𐤍𐤅 (father [our])".
// lexicon/reading-form-rules.json: the component named by `drop` (𐤉 nme-j [My/Of]) is
// REMOVED when it stands between the root and the `before` suffix (𐤍𐤅 prs-1cp [Our]) —
// the word's tokens are 𐤀𐤁 + 𐤍𐤅, its letters 𐤀𐤁𐤍𐤅, it reads Abanaw. A deliberate
// exception to "no eliding": his word, his spelling. build-surface-index.js bakes the same
// drop into the chips and server.js applies it to the live parser and to an index baked
// before the rule (applyReadingFormRules in both — KEEP IN SYNC); the loader below applies
// it too, so the reading text never waits for a rebuild. The corpus's own word_raw
// (tokens_bhs / tokens_nt / the verse's Hebrew text) is not rewritten: it stays the lookup
// key for the surface explorer and search.
let FORM_RULES = null;
export function loadFormRules() {
  if (FORM_RULES) return FORM_RULES;
  let raw = {};
  try { raw = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'reading-form-rules.json'), 'utf8')); } catch { raw = {}; }
  FORM_RULES = (raw.rules || []).filter(r => r && r.root && r.drop && r.before);
  return FORM_RULES;
}
const snKey = sn => (sn ? 'H' + String(sn).replace(/^H+/i, '') : '');
/** The components with every reading-form rule applied (a new array when one applied).
 *  wordRaw, when given, must spell root + dropped letter as written — 𐤌𐤀𐤉𐤁𐤉𐤍𐤅 "from our
 *  enemies", which the HEB parse tags H1, is not "our father". */
export function applyFormRules(comps, wordRaw) {
  const rules = loadFormRules();
  if (!rules.length || !Array.isArray(comps) || comps.length < 3) return comps;
  let out = comps;
  for (const R of rules) {
    const i = out.findIndex(c => c && c.css === 'root' && c.paleo === R.root && (!R.sn || !c.sn || snKey(c.sn) === R.sn));
    if (i < 0) continue;
    const a = out[i + 1], b = out[i + 2];
    if (!a || !b || a.css !== R.drop || b.css !== R.before || !a.paleo || !b.paleo) continue;
    if (wordRaw && !String(wordRaw).includes(R.root + a.paleo)) continue;
    out = [...out.slice(0, i + 1), ...out.slice(i + 2)];
  }
  return out;
}
const PROCLITIC_TR = '(?:Wa|Ha|Ba|La|Ma|Ka|Sha)';
/** A spelling the rules retired -> the one they write ("LaAbayanaw" -> "LaAbanaw"). */
export function respellRetired(text) {
  let out = String(text || '');
  for (const R of loadFormRules()) {
    if (!R.retired || !R.form || !out.toLowerCase().includes(R.retired.toLowerCase())) continue;
    out = out.replace(new RegExp(`\\b(${PROCLITIC_TR}*)${R.retired}\\b`, 'g'), `$1${R.form}`)
             .replace(new RegExp(`\\b${R.retired.toLowerCase()}\\b`, 'g'), R.form.toLowerCase());
  }
  return out;
}
/** [{ re, form, retired }] — the parallel gate fails a reading text that still has one. */
export const retiredForms = () => loadFormRules().filter(R => R.retired && R.form)
  .map(R => ({ retired: R.retired, form: R.form, re: new RegExp(`\\b${PROCLITIC_TR}*${R.retired}\\b|\\b${R.retired.toLowerCase()}\\b`) }));

/** Genesis 1-2 keep the bare-root reading text (fieldy's on-ramp). */
export const modformApplies = (canon, chapter) => !(Number(canon) === 1 && Number(chapter) <= 2);

const PROCLITIC_SN = /^H900\d$/;
// server.js isParticle: an affix makes a preposition a whole word (אֵלַי "to me")
const HAS_AFFIX = /\b(?:prs|pfm|vbs|nme|vbe|uvf)=(?!absent\b|none\b)/;
const SUFFIX_CSS = ['nme-', 'prs-', 'vbe-', 'uvf-', 'mod-suff-unk', 'mod-dbl'];
const isSuffixCss = css => SUFFIX_CSS.some(p => (css || '').startsWith(p));
const isRootCss = css => css === 'root' || css === 'mod-nmpr';

/** Transliterate a block as one word and case it per morpheme (server.js
 *  transliterateBlock + caseComponentTranslits, same rules). */
export function formOf(comps) {
  const letters = comps.reduce((n, c) => n + [...(c.paleo || '')].length, 0);
  let k = 0;
  const parts = comps.map(c => {
    let t = '';
    for (const ch of c.paleo || '') {
      const m = CHAR_MAP[ch];
      t += m ? (k === letters - 1 ? m.fin : m.med) : '';
      k++;
    }
    return t;
  });
  const rootIdx = comps.findIndex(c => isRootCss(c.css));
  // server.js caseComponentTranslits (kept in sync): a chip after its word's head is a suffix,
  // whatever its colour class (Aramaic emphatic 𐤀 = "ApawaA" -> "Apawaa").
  const isHead = c => isRootCss(c.css) || Object.prototype.hasOwnProperty.call(c, 'lemmaTranslit');
  const afterHead = i => { for (let j = i - 1; j >= 0; j--) if (isHead(comps[j]) && comps[j].token_ordinal === comps[i].token_ordinal) return true; return false; };
  return parts.map((t, i) => {
    if (!t) return '';
    const suf = (isSuffixCss(comps[i].css) && (rootIdx < 0 || i > rootIdx)) || (!isHead(comps[i]) && afterHead(i));
    return suf ? t.toLowerCase() : t.charAt(0).toUpperCase() + t.slice(1);
  }).join('');
}

/** The same, as the FIRST part of a longer word: no final letter form ("Mawala" in MawalaHaAlahayam). */
export function medialForm(comps) {
  const f = formOf([...comps, { paleo: '\u{10900}', css: 'mod-suff-unk' }]);
  return f.slice(0, -1);
}

/** The display's joined words of a verse: Map normalized joined spelling -> { host, members } (every chain of words
 *  flagged joinNext and the word after it; a maqaf join keeps a hyphen, which the normalisation ignores). */
export function joinedChains(words) {
  const out = new Map();
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  for (let k = 0; k < words.length; k++) {
    const joins = w => !!(w && (w.joinNext || w.maqafAfter));   // a maqaf joins too (the mechanical baseline, 2026-11-18)
    if (!joins(words[k]) || (k && joins(words[k - 1]))) continue;   // chain starts here
    let lead = '', m = k;
    const members = [];
    while (m < words.length - 1 && joins(words[m])) {
      members.push(words[m]);
      lead += (words[m].joinMaqaf || words[m].maqafAfter) ? words[m].form + '-' : medialForm(words[m].comps);
      m++;
    }
    out.set(norm(lead + words[m].form), { host: words[m], members });
  }
  // and every group the mechanical baseline writes (a name after a particle stands apart; a maqaf always joins)
  for (const g of mechanicalPairs(words, () => '', {})) if (g.words.length > 1) {
    const key = norm(g.form); if (!out.has(key)) out.set(key, { host: g.words[g.words.length - 1], members: g.words.slice(0, -1) });
  }
  return out;
}

/** JOINED WORDS (2026-10-30): every pair whose Hebrew word the display joins onto the next word is written as ONE pair —
 *  "Mawal (before) HaAlahayam (the God)" -> "MawalaHaAlahayam (before the God)"; across a maqaf the halves keep their
 *  own forms with a hyphen ("Al-HaAratz"). Only pairs that stand next to each other (nothing but space between) and are
 *  those two Hebrew words, in order. A NAME after the particle is not joined yet (the divine-name / name-form gates know
 *  names only after Wa/Ha/La/Ba/Ka/Ma). Returns { text, joined, skippedNames }. */
export function joinFolded(text, words0) {
  let out = String(text || '');
  const words = (words0 || []).map(w => ({ ...w }));
  if (!words.some(w => w.joinNext)) return { text: out, joined: 0, skippedNames: 0 };
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const fits = (pw, w) => { const n = norm(pw); return !!n && !w._dead && (n === norm(w.form) || n === w.rootTr || (w.snTr && n === w.snTr) || n === w._alias); };
  let joined = 0, skippedNames = 0;
  for (let guard = 0; guard < 40; guard++) {
    const PAIR = /\b([A-Za-z][A-Za-z'’-]*)\s+\(([^()]*)\)/g;
    const pairs = []; let m, d = 0, last = 0;
    while ((m = PAIR.exec(out))) {
      for (let k = last; k < m.index; k++) { if (out[k] === '(') d++; else if (out[k] === ')' && d) d--; }
      last = m.index + m[0].length;
      if (!d) pairs.push({ i: m.index, end: last, w: m[1], g: m[2] });
    }
    // map pairs to Hebrew words in order
    let wi = 0; const at = [];
    for (const p of pairs) {
      let k = wi; while (k < words.length && !fits(p.w, words[k])) k++;
      if (k < words.length) { at.push(k); wi = k + 1; } else at.push(-1);
    }
    let did = false;
    for (let x = 0; x + 1 < pairs.length; x++) {
      const k = at[x];
      if (k < 0 || at[x + 1] !== k + 1 || !words[k].joinNext) continue;
      if (!/^\s+$/.test(out.slice(pairs[x].end, pairs[x + 1].i))) continue;
      const a = words[k], b = words[k + 1];
      if (b.isName) { skippedNames++; continue; }
      const form = a.joinMaqaf ? `${pairs[x].w}-${pairs[x + 1].w}` : (a._lead != null ? a._lead : medialForm(a.comps)) + pairs[x + 1].w;
      const g = [pairs[x].g.trim(), pairs[x + 1].g.trim()].filter(Boolean).join(' ');
      out = out.slice(0, pairs[x].i) + `${form} (${g})` + out.slice(pairs[x + 1].end);
      // the joined pair is now word b's (a chain: 𐤊𐤀𐤔𐤓 + 𐤀𐤕 + host joins on the next turn)
      a._dead = true; b._alias = norm(form);
      // if b joins on in turn, its lead is everything before its own spelling + its own medial form (KaAshara+Atha+HaDabar)
      b._lead = form.slice(0, form.length - pairs[x + 1].w.length) + medialForm(b.comps);
      joined++; did = true; break;
    }
    if (!did) break;
  }
  return { text: out, joined, skippedNames };
}

// ── English that EXPRESSES a modification ──────────────────────────────────────
const W = s => new Set(s.split(/\s+/));
const PREP = {
  '𐤁': W('in into with by at among on upon through within when against inside'),
  '𐤋': W('to for into unto toward towards of at belongs belonging'),
  '𐤌': W('from out than of away since because off'),
  '𐤊': W('as like according when about just such'),
  '𐤔': W('that which who whom whose what'),
};
const PREP_TR = { '𐤁': 'Ba', '𐤋': 'La', '𐤌': 'Ma', '𐤊': 'Ka', '𐤔': 'Sha' };
export const PREP_EN = () => PREP;
export const PRS_EN = () => PRS;
const CONJ = W('and but then so now yet or also even');
const ART = W('the this that these those o');
const PRS = {
  '1cs': W('my me mine myself'), '1cp': W('our us ours ourselves'),
  '2ms': W('your you yours yourself thee thy thine'), '2fs': W('your you yours yourself thee thy thine'),
  '2mp': W('your you yours yourselves ye'), '2fp': W('your you yours yourselves ye'),
  '3ms': W('his him its it himself itself'), '3fs': W('her hers its it herself itself'),
  '3mp': W('their them theirs themselves'), '3fp': W('their them theirs themselves'),
};
const SUBJ = { '1cs': W('i'), '1cp': W('we us let'), '2': W('you thou ye'), '3ms': W('he it'), '3fs': W('she it'), '3': W('he she it they') };
const AUX = W('will shall would should may might must be is are was were been being have has had do does did let can could');
const BETWEEN = W('the a an that this these those own to of');
const IRREG_PL = W('men women children people feet teeth oxen sheep cattle brethren kine mice geese lice');
const isPluralEng = ws => ws.some(w => IRREG_PL.has(w) || (w.length > 3 && /s$/.test(w) && !/(ss|us|is|ous)$/.test(w)));

/** What one modification is, for the purposes of the reading text. */
function modInfo(c, source) {
  const css = c.css || '', p = c.paleo || '';
  if (css === 'mod-conj') return { kind: 'pre', eng: CONJ, label: 'and' };
  if (css === 'mod-art') return { kind: 'pre', eng: ART, label: 'the' };
  if (css === 'mod-prep' && PREP[p]) {
    // the chip's own word, unless it is a placeholder (𐤔 "[𐤔]"): then the letter's sense
    let lab = (c.translation || '').replace(/[\[\]]/g, '').split('/')[0].trim();
    if (!lab || /[\u{10900}-\u{10915}]/u.test(lab)) lab = { '𐤔': 'who', '𐤁': 'in', '𐤋': 'to', '𐤌': 'from', '𐤊': 'as' }[p] || '';
    return { kind: 'pre', eng: PREP[p], label: lab || null, inf: p === '𐤋' };
  }
  if (css.startsWith('pfm-') && css !== 'pfm-ptcp') { const pr = css.slice(4);
    return { kind: 'subj', eng: SUBJ[pr] || SUBJ[pr[0]] || SUBJ['3'], label: null, pr }; }
  if (css.startsWith('vbe-')) return { kind: 'subj-suf', eng: SUBJ[css.slice(4)] || SUBJ[css.slice(4, 5)] || W('they'), label: null, pr: css.slice(4) };
  if (css.startsWith('prs-')) { const pr = css.slice(4);
    const lab = { '1cs': 'My', '1cp': 'Our', '2ms': 'Your', '2fs': 'Your', '2mp': 'Your (pl)', '2fp': 'Your (pl)', '3ms': 'His', '3fs': 'Her', '3mp': 'Their', '3fp': 'Their' }[pr];
    // the HEB edition (NT/Apocrypha) has no morphology: a final yod is parsed as "my", but
    // it is as often the construct plural (עֲנִיֵּי "the poor of", Matthew 5:3) — never print
    // a [My] the text cannot vouch for
    const guess = source && source !== 'BHS' && pr === '1cs';
    return { kind: 'suf', eng: PRS[pr] || W(''), label: guess ? null : (lab || null), pron: true, pr }; }
  if (css === 'uvf-conn') return { kind: 'any', eng: W(''), label: 'Emphatic' };
  if (css === 'uvf-dir') return { kind: 'suf', eng: W('to toward towards into unto'), label: 'Toward' };
  if (css.startsWith('nme-') && /Plural/i.test(c.translation || '')) return { kind: 'plural', eng: null, label: 'Plural' };
  return null;   // gender, construct, stems, participle: not glossed (English never carries them)
}

/** The Hebrew WORDS of one verse, in order, from surface-index.db. */
export function verseWordsLoader(sdb) {
  const st = sdb.prepare(`SELECT o.token_ordinal ord, o.word_raw, o.strongs sn, o.pos, o.morph, t.components
      FROM surface_occurrences o LEFT JOIN token_surfaces t ON t.source = o.source AND t.word_raw = o.word_raw
           AND t.strongs = o.strongs AND t.pos = o.pos AND t.morph = o.morph
      WHERE o.source = ? AND o.book_id = ? AND o.chapter = ? AND o.verse = ? ORDER BY o.token_ordinal`);
  // His location overrides (lexicon/strongs-location-overrides.json, book:chapter:verse:ordinal) give ONE occurrence
  // another Strong's — a homograph split like H3603a kikkar "talent" vs H3603 "plain" (2026-11-03). server.js applies
  // them to every row it serves; the reading text must read the same number, or his homograph for it never applies.
  let LOC = {};
  try { LOC = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'strongs-location-overrides.json'), 'utf8')); } catch { LOC = {}; }
  const locLetters = x => [...String(x || '')].filter(ch => ch >= '\u{10900}' && ch <= '\u{10915}').join('');
  // His RENUMBERED Strong's (lexicon/strongs-renumber.json: H1330 -> H1151b Banathawalah, H802 -> H378a …): the corpus
  // tokens keep the old number and the old root, but his gloss is keyed by the NEW number and root
  // ("𐤁𐤍𐤕𐤅𐤋𐤄_H1151b": "Virgin"). server.js renumbers every row it serves; the reading text must read the same number
  // and root, or his entry never reaches it (fieldy 2026-12-10, Lev 21:14 "KayaAm-Banathawalah (surely only 𐤁𐤕𐤅𐤋𐤄)").
  // Only the number and the root's true_root change — the word's letters (paleo) stay as written.
  let RENUM = {}, RROOTS = {};
  try { RENUM = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'strongs-renumber.json'), 'utf8')); } catch { RENUM = {}; }
  try { RROOTS = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'strongs-roots.json'), 'utf8')); } catch { RROOTS = {}; }
  const renumberOf = sn => { const e = RENUM[String(sn || '').replace(/^H?/i, 'H')]; return e && typeof e === 'object' && typeof e.to === 'string' ? e : null; };
  return (source, b, c, v) => {
    const words = []; let pending = [];
    // ONE HEBREW WORD = WHAT THE DISPLAY DRAWS (fieldy, 2026-10-30: "make my texts match the hebrew — all connected words
    // match on both sides, no differences including spaces"). server.js groupSurfaceTokens joins a preposition /
    // conjunction / article with no suffix (and the interrogative 𐤄) onto the word after it (𐤌𐤅𐤋 + 𐤄𐤀𐤋𐤄𐤉𐤌 =
    // MawalaHaAlahayam), and two words across a maqaf when they share one Strong's number. Each word here stays its own
    // word (its English is found per word), flagged `joinNext` (+ `joinMaqaf` when a maqaf stands between) so
    // joinFolded() writes the pair the way the display draws it.
    let maqafSince = false, prevWord = null, prevRowSn = '';
    for (const r of st.all(source, b, c, v)) {
      if (r.pos === 'punct' || !String(r.word_raw || '').match(/[\u{10900}-\u{1091F}]/u)) {
        const isMq = String(r.word_raw || '').includes('\u05BE');
        if (isMq) {
          maqafSince = true;
          if (prevWord) prevWord.maqafAfter = true;   // display "Kal⁻ Mashawashah" = baseline "Kal-Mashawashah"
          // two words sharing one Strong's across a maqaf are one display word
          if (prevWord && !prevWord.joinNext) prevWord._maqafSn = prevRowSn;
        }
        continue;
      }
      let comps; try { comps = JSON.parse(r.components || '[]'); } catch { comps = []; }
      // a stem chip with no letters ("[passive]", "[causing]") is a modification like any other: the reading text says it too
      // (fieldy 2026-12-30: "Nothing should be dropped")
      comps = comps.filter(x => x && (x.paleo || (/^vbs-/.test(x.css || '') && x.translation)));
      if (!comps.some(x => x.paleo)) comps = [];
      { const ov = LOC[`${b}:${c}:${v}:${r.ord}`];
        if (ov && typeof ov.strongs === 'string' && /^H\d+[a-z]?$/i.test(ov.strongs)
            && (!ov.word_raw || locLetters(ov.word_raw) === locLetters(r.word_raw))) {
          r.sn = ov.strongs;
          const rc = comps.find(x => x.css === 'root'); if (rc) comps = comps.map(x => x === rc ? { ...x, sn: /^H/i.test(String(x.sn || '')) ? ov.strongs : ov.strongs.replace(/^H+/i, '') } : x);
        } }
      { const rn = renumberOf(r.sn);
        if (rn) {
          const newRoot = RROOTS[rn.to] || '';
          r.sn = rn.to;
          comps = comps.map(x => {
            if (x.css !== 'root') return x;
            const y = { ...x, sn: /^H/i.test(String(x.sn || '')) || !x.sn ? rn.to : rn.to.replace(/^H+/i, '') };
            if (newRoot && (!rn.raw_root || !y.true_root || y.true_root === rn.raw_root || y.true_root === x.paleo)) y.true_root = newRoot;
            return y;
          });
        } }
      // every letter of the word must be in its components: an index baked before
      // build-surface-index's coverLetters() can hold 𐤋𐤊𐤍 as the lone chip 𐤋 ("L (To)")
      { const raw = [...String(r.word_raw || '')].filter(ch => ch >= '\u{10900}' && ch <= '\u{10915}');
        const have = [...comps.map(x => x.paleo).join('')];
        let k = 0; for (const ch of have) if (k < raw.length && raw[k] === ch) k++;
        if (raw.length && k < raw.length && have.length < raw.length && have.every((ch, q) => ch === raw[q])) {
          const tail = raw.slice(have.length).join('');
          comps = [...comps, comps.some(x => x.css === 'root') ? { paleo: tail, css: 'mod-suff-unk' } : { paleo: tail, true_root: tail, translation: tail, gloss_src: 'none', css: 'root' }];
        } }
      if (!comps.length) continue;                                  // punctuation / maqaf
      comps = applyFormRules(comps, r.word_raw);                    // "our father" is 𐤀𐤁 + 𐤍𐤅, Abanaw
      const single = [...(r.word_raw || '')].length === 1;
      // a preposition carrying its own pronoun (בּוֹ "in him", לִי "to me", לָהֶם "to them") is a
      // WORD of its own — only a bare letter is a proclitic of the next word
      // (any lone proclitic letter: the BHS rows H9000-H9009, and the interrogative 𐤄 of 𐤄𐤌𐤍
      // Genesis 3:11, which has no Strong's — "H (the)" stood alone 1,606 times in the OT)
      if (single && comps.length === 1 && '𐤅𐤄𐤁𐤋𐤊𐤌𐤔'.includes(r.word_raw) && (PROCLITIC_SN.test(r.sn || '') || /^(prep|conj|art|inrg)$/.test(r.pos || ''))) { pending.push(...comps); continue; }
      // a single letter is never a word of its own (fieldy): the Aramaic emphatic 𐤀 (BHS row,
      // pos art, Ezra/Daniel) closes the word before it; any other lone letter (a numeral, a
      // suspended letter) joins the word after it
      if (single && !pending.length && [...comps.map(x => x.paleo).join('')].length === 1) {
        const prev = words[words.length - 1];
        if (r.word_raw === '𐤀' && /art/.test(r.pos || '') && prev) { prev.comps.push({ ...comps[0], css: 'nme-emph' }); prev.form = formOf(prev.comps); continue; }
        pending.push(...comps); continue;
      }
      const all = [...pending, ...comps]; pending = [];
      // a preposition standing as its own word (אֵלָיו "to him", לְךָ "to you") has no root
      // component: the preposition is its head, the pronoun its suffix
      const root = all.find(x => isRootCss(x.css)) || (/prep/.test(r.pos || '') && all.find(x => x.css === 'mod-prep')) || all[all.length - 1];
      words.push({ raw: r.word_raw, pos: r.pos || '', morph: r.morph || '', ord: r.ord, sn: r.sn ? 'H' + String(r.sn).replace(/^H+/i, '') : '', comps: all, form: formOf(all),
                   rootTr: formOf([{ ...root, css: 'root' }]).toLowerCase(), isName: root.css === 'mod-nmpr' || /nmpr/.test(r.pos || ''),
                   snTr: (() => { const k = r.sn ? 'H' + String(r.sn).replace(/^H+/i, '') : ''; return ROOTS[k] ? formOf([{ paleo: ROOTS[k], css: 'root' }]).toLowerCase() : ''; })(),
                   mods: all.filter(x => x !== root).map(x => {
                     const mi = modInfo(x, source);
                     // HEB edition: יְנֻחָמוּ "they will be comforted" — the parse calls a verb's
                     // final 𐤅 after a prefix "his"; it is the plural ending
                     if (mi && mi.pron && source !== 'BHS' && x.paleo === '𐤅' && all.some(y => /^pfm-/.test(y.css || ''))) return { ...mi, label: null };
                     return mi;
                   }).filter(Boolean) });
      {
        const w = words[words.length - 1], sn = r.sn ? 'H' + String(r.sn).replace(/^H+/i, '') : '';
        // the word before this one: does the display join it onto this one?
        if (prevWord && prevWord !== w) {
          if (prevWord.joinNext) prevWord.joinMaqaf = maqafSince;
          else if (prevWord._maqafSn && maqafSince && sn && prevWord._maqafSn === sn) { prevWord.joinNext = true; prevWord.joinMaqaf = true; }
        }
        const isPart = (r.pos === 'inrg' && r.word_raw === '𐤄') || (/^(prep|conj|art)$/.test(r.pos || '') && !HAS_AFFIX.test(r.morph || ''));
        if (isPart) w.joinNext = true;
        prevWord = w; prevRowSn = sn; maqafSince = false;
      }
    }
    if (pending.length && words.length) { const last = words[words.length - 1]; last.comps.push(...pending.map(x => ({ ...x, css: 'mod-suff-unk' }))); last.form = formOf(last.comps); }
    // a particle / shared-Strong's maqaf pair with no word after it joins nothing
    if (words.length) { const last = words[words.length - 1]; delete last.joinNext; delete last.joinMaqaf; delete last.maqafAfter; }
    for (const w of words) delete w._maqafSn;
    return words;
  };
}

const engWords = s => (String(s).toLowerCase().match(/[a-z']+/g) || []);
/** "Form (english [Label·Label])" — a label only for a modification the English lacks. */
export function pairFor(word, english) { const p = pairParts(word, english); return renderPair(p); }
export const renderPair = p => p.word ? `${p.form} (${weave(p.word, p.english)})` : `${p.form} (${p.english}${p.labels.length ? ' [' + p.labels.join('·') + ']' : ''})`;
/** The same, as parts — apply-web-strongs expands a pair back into plain English for the
 *  WEB quote restorer and folds it again afterwards. */
export function pairParts(word, english) {
  const ws = engWords(english);
  const has = set => set && ws.some(w => set.has(w));
  const labels = [];
  for (const m of word.mods) {
    if (!m.label) continue;
    if (m.kind === 'plural') { if (!isPluralEng(ws)) labels.push(m.label); continue; }
    // 𐤋 on a verb is the infinitive marker ("LaAmar", saying) — English never needs it marked
    if (m.inf) continue;   // 𐤋 reads to/for/of/infinitive/"become" by context — never forced into a label
    if (m.kind === 'any' || !has(m.eng)) labels.push(m.label);
  }
  return { form: word.form, english, labels, word };
}

/** English words to the LEFT of a pair that this word's modifications account for:
 *  "in that day", "and the fruit", "our own bread", "we will eat". Returns how many
 *  words (counting back from the pair) to absorb. Never crosses punctuation, quotes or
 *  another gloss. */
export function absorbLeftCount(prevTokens, word) {
  const isVerb = word.mods.some(m => m.kind === 'subj' || m.kind === 'subj-suf');
  const triggers = word.mods.filter(m => m.kind === 'pre' || m.kind === 'suf' || m.kind === 'subj');
  let best = 0;
  for (let n = 1; n <= Math.min(5, prevTokens.length); n++) {
    const tok = prevTokens[prevTokens.length - n];
    const opener = /^["“‘(]+[A-Za-z]/.test(tok);            // “We — the word counts, the quote stays outside
    const raw = opener ? tok.replace(/^["“‘(]+/, '') : tok;
    if (/[^A-Za-z'’-]/.test(raw)) break;                     // punctuation, a gloss: a boundary
    const w = raw.toLowerCase().replace(/[^a-z']/g, '');
    if (!w) break;
    const trig = triggers.some(m => m.eng && m.eng.has(w));
    if (trig) { best = n; if (opener) break; continue; }
    if (opener) break;
    if (BETWEEN.has(w) || (isVerb && AUX.has(w))) continue;
    break;
  }
  return best;
}

/** Object pronoun right after a verb with a pronoun suffix ("struck him"). 0 or 1. */
export function absorbRightCount(nextTokens, word) {
  if (!nextTokens.length || !word.mods.some(m => m.pron)) return 0;
  const raw = nextTokens[0]; const w = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (!/^[A-Za-z]+[,.;:!?]?$/.test(raw)) return 0;
  return word.mods.some(m => m.pron && m.eng.has(w)) && /^(him|her|them|me|us|you|it|thee)$/.test(w) ? 1 : 0;
}

/** Upgrade every "word (gloss)" in a verse's text whose word is one of this verse's
 *  Hebrew roots: the word becomes the full form, the gloss absorbs the English its
 *  modifications account for. Names are left as they are. Returns { text, n }. */
export function mergeModforms(text, words, opts = {}) {
  // opts.all — every pair whose word is one of the verse's roots becomes its full form, even a
  //            word with no modification ("kasap (money)" -> "Kasap (money)"), as the OT's
  //            machine text reads. Off for fieldy's saved verses (his casing kept there).
  // A pair may carry a marker U+E002<ord>U+E003 in front of its word (merge-modforms puts
  // one on every pair it built from the aligner): then it is THAT Hebrew word, not the
  // first unused one with the same root.
  if (!text || !words.length) return { text: opts.keepMarks ? String(text || '') : String(text || '').replace(/\uE002\d+r?\uE003/g, ''), n: 0 };
  const PAIR = /(?:\uE002(\d+)(r?)\uE003)?\b([A-Za-z][A-Za-z'’-]*)\s+\(([^()]{1,80})\)/g;
  const used = new Set();
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const hits = [];
  const depthAt = i => { let d = 0; for (let k = 0; k < i; k++) { if (text[k] === '(') d++; else if (text[k] === ')' && d) d--; } return d; };
  // A NAME pair already written as one of the verse's words ("LaAbaram (Abram)" = word 𐤋𐤀𐤁𐤓𐤌) claims
  // that word FIRST. Otherwise a later bare "Abaram (Abram)" took the first unclaimed Abram (the
  // 𐤋-prefixed one) and became "LaAbaram" too — every run added a copy (Gen 14:13 held ten, 2026-10-30).
  for (const m of text.matchAll(PAIR)) {
    const n = norm(m[3]); if (!n) continue;
    const x = words.find(y => y.isName && !used.has(y) && norm(y.form) === n);
    if (x) used.add(x);
  }
  for (const m of text.matchAll(PAIR)) {
    if (depthAt(m.index)) continue;                    // a pair inside another gloss: "Ahayah (I hayah (come to pass))"
    const w = norm(m[3]);
    if (!w || m[3].includes('-')) continue;
    // a NAME is never merged: a capitalised gloss that is a name, or a name's spelling glossed
    // with a capital ("sham (name)" is a word — Sham (Shem) is a name)
    const g = m[4].trim();
    if (!g) continue;                                                         // "Yahawah ()": the gold marker, never touched
    if (!m[1] && /^[A-Z]/.test(g) && (NAME_ENG.has(g.toLowerCase()) || (NAME_TR.has(w) && words.some(x => x.isName && (x.rootTr === w || x.snTr === w))))) {   // "Palal (Pray)" is the verb, not Palal of Nehemiah 3   // (a marked pair was built from a non-name Hebrew word)
      // A NAME takes its proclitics like any word — fieldy: "the whole Wa...(and ...) is a
      // common hebrew pattern so it makes sense that it exists across my corpus regardless of
      // the writing period" — "and Yawasap (Joseph)" -> "WaYawasap (and Joseph)". Only and /
      // the / a preposition attach, and the name keeps the spelling the name rules gave it:
      // the HEB parse can read the yod of Yosef as a verb prefix ("WaYaYawasap").
      const nw = words.find(x => !used.has(x) && (x.rootTr === w || x.snTr === w));
      if (!nw) continue;
      used.add(nw);
      const ri = nw.comps.findIndex(c => isRootCss(c.css));
      const pre = (ri < 0 ? [] : nw.comps.slice(0, ri)).filter(c => c.css === 'mod-conj' || c.css === 'mod-art' || (c.css === 'mod-prep' && PREP_TR[c.paleo]));
      if (!pre.length || pre.length !== (ri < 0 ? 0 : ri) && nw.comps.slice(0, ri).some(c => !pre.includes(c) && !String(c.css || '').startsWith('pfm-'))) continue;
      const lead = pre.map(c => c.css === 'mod-conj' ? 'Wa' : c.css === 'mod-art' ? 'Ha' : PREP_TR[c.paleo]).join('');
      hits.push({ m, word: { form: lead + m[3], ord: nw.ord, isName: true, mods: pre.map(c => modInfo(c, 'BHS')).filter(Boolean) } });
      continue;
    }
    let word = null;
    if (m[1]) { word = words.find(x => String(x.ord) === m[1] && !x.isName) || null; if (!word) continue; if (m[2]) { used.add(word); continue; } }   // 'r': already rendered   // the marker is authoritative
    else {
      const done = words.find(x => !used.has(x) && norm(x.form) === w && (x.mods.length || opts.all));
      if (done) { used.add(done); if (!opts.all || m[3] === done.form) continue; word = done; }   // already a full form — and that word is taken
      else {
        const cands = words.filter(x => !used.has(x) && !x.isName && x.rootTr === w);
        if (!cands.length) cands.push(...words.filter(x => !used.has(x) && !x.isName && x.snTr && x.snTr === w));
        if (!cands.length) continue;
        word = cands[0];
      }
    }
    used.add(word);
    if (!word.mods.length && !opts.all) continue;                              // nothing to add — keep as is
    hits.push({ m, word });
  }
  let out = text;
  for (const { m, word } of hits.reverse()) {
    const start = m.index, end = m.index + m[0].length;
    const before = out.slice(0, start), after = out.slice(end);
    const prevTokens = before.split(/\s+/).filter(Boolean);
    const take = absorbLeftCount(prevTokens, word);
    const nextTokens = after.split(/\s+/).filter(Boolean);
    const takeR = absorbRightCount(nextTokens, word);
    const leftWords = take ? prevTokens.slice(-take) : [];
    let head = before, quote = '';
    if (take) {
      const re = new RegExp(`(?:\\S+\\s+){${take}}$`); head = before.replace(re, '');
      const q = leftWords[0].match(/^["“‘(]+/); if (q) { quote = q[0]; leftWords[0] = leftWords[0].slice(q[0].length); }
    }
    let tail = after, rightWord = '';
    if (takeR) { const mm = after.match(/^\s+([A-Za-z]+)([,.;:!?]?)/); rightWord = mm[1]; tail = (mm[2] || '') + after.slice(mm[0].length); }
    const english = [...leftWords, m[4], rightWord].filter(Boolean).join(' ');
    out = head + quote + (opts.keepMarks && word.ord != null ? `\uE002${word.ord}r\uE003` : '') + pairFor(word, english) + tail;
  }
  return { text: opts.keepMarks ? out : out.replace(/\uE002\d+r?\uE003/g, ''), n: hits.length };
}

// ── WOVEN GLOSSES (fieldy, 2026-10-01) ─────────────────────────────────────────────────
// "i dont want any text in brackets unless thats the only context it provides" — his Gen 2:7
// reads "WaYaYatzar (And formed / shaped) … BaApayaw (into his nostrils)". A modification the
// English lacks is written INTO the English, not as a [label]: "(And sent)", "(who mourn -
// plural)". Prefixes go in front (and, in, the, his); a pronoun suffix on a verb is its object
// ("struck him"); plural / emphatic, which English has no word for, follow " - ".
const LIGHT = new Set(('a an the and or but if for nor so yet of to in into on onto at by with from as than that this these those which who whom whose what i me my we us our you your he him his she her it its they them their ' +
  'be is are was were been being have has had do does did will shall would should may might must can could not no up out there then when where while all any some').split(' '));
const REVERENT = new Set('God Lord LORD Heaven Heavens Kingdom Spirit Son Father Holy Word Christ Messiah Name Most High Almighty Savior Lamb Good News Man'.split(' '));
// "NOT" (his lexicon) -> "not": an all-caps word is lowered whole, never "nOT"
const lowerFirst = s => /^[A-Z]{2,}(?![a-z])/.test(s) ? s.replace(/^[A-Z]+/, x => x.toLowerCase()) : s.charAt(0).toLowerCase() + s.slice(1);
const OBJ = { '1cs': 'me', '1cp': 'us', '2ms': 'you', '2fs': 'you', '2mp': 'you', '2fp': 'you', '3ms': 'him', '3fs': 'her', '3mp': 'them', '3fp': 'them' };
const POSS = { '1cs': 'my', '1cp': 'our', '2ms': 'your', '2fs': 'your', '2mp': 'your', '2fp': 'your', '3ms': 'his', '3fs': 'her', '3mp': 'their', '3fp': 'their' };
export function weave(word, english) {
  const eng = String(english || '').replace(/\s+/g, ' ').trim();
  const ws = engWords(eng);
  const has = set => set && ws.some(w => set.has(w));
  const isVerb = /verb/i.test(word.pos || '') || word.mods.some(m => m.kind === 'subj' || m.kind === 'subj-suf');
  const objSuffix = isVerb || /prep/i.test(word.pos || '');
  const pre = [], post = [];
  for (const m of word.mods) {
    if (!m.label && !m.pron) continue;
    if (m.kind === 'plural') { if (!isPluralEng(ws)) post.push('plural'); continue; }
    if (m.inf) continue;                                     // 𐤋: to/for/of/infinitive by context
    if (m.kind === 'any') { post.push(String(m.label).toLowerCase()); continue; }
    if (has(m.eng)) continue;
    if (m.pron) { if (!m.label) continue; if (objSuffix) post.unshift(OBJ[m.pr] || ''); else pre.push(POSS[m.pr] || ''); continue; }
    if (m.label === 'Toward') { pre.push('toward'); continue; }
    if (m.label === 'the' && isVerb) { if (!ws.some(w => /^(who|whoever|whom|which|that|those)$/.test(w))) pre.push('who'); continue; }     // HaAbalayam: "who mourn"
    pre.push(String(m.label).toLowerCase());
  }
  const objs = post.filter(x => Object.values(OBJ).includes(x)), notes = post.filter(x => !objs.includes(x));
  let body = [word.sn === 'H853' && /^entirety$/i.test(eng) ? 'the entirety of' : eng, ...objs].filter(Boolean).join(' ');
  if (pre.length && body) {
    const cap = /^[A-Z]/.test(body);
    const first = body.split(' ')[0];
    // a capital the English keeps mid-sentence (a name, Heaven, Spirit, Son) stays; only a
    // sentence's first capital moves to the woven word in front ("And sent")
    const keepCap = first === 'I' || (!LIGHT.has(first.toLowerCase()) && (NAME_ENG.has(first.toLowerCase()) || REVERENT.has(first.replace(/[’']s$/, ''))));
    const POSSW = new Set(Object.values(POSS));
    const lead = [];   // "from work" + his -> "from his work", never "his from work"
    if (pre.every(x => POSSW.has(x))) { const bw = body.split(' '); while (bw.length > 1 && /^(and|or|but|from|in|into|to|for|of|with|by|on|upon|as|at|unto|over|under|before|after|against|among|through|toward|towards)$/i.test(bw[0])) lead.push(bw.shift()); body = bw.join(' '); }
    let p = pre.filter(Boolean).join(' ');
    if (lead.length) { body = `${lead.join(' ')} ${p} ${body}`; }
    else {
    if (cap && !keepCap) { body = lowerFirst(body); p = p[0].toUpperCase() + p.slice(1); }
    body = `${p} ${body}`;
    }
  }
  if (hasConj(word)) body = leadAnd(body);
  return notes.length ? `${body} - ${notes.join(', ')}` : body;
}

// ── THE BASELINE GLOSS IS THE WORD'S OWN ENGLISH (fieldy, 2026-10-22) ─────────────────────
// "clean up the baseline translations to not try so much context, it should use only the words
// and modifications that exist. so 'ThaThaShachawah' should translate (you [reflexive] bow),
// ThaIbadam (you serve them), WaLaa (And not)" — Exodus 20:5 read "ThaThaShachawah (you shall
// not bow yourself down to them) … ThaIbadam (nor serve them them for I your),,". The WEB tags
// English in chunks ("to them, nor serve" -> serve), and its helpers belong to other Hebrew
// words or to no letter at all. A machine gloss keeps:
//   - the content words of its chunk — those your lexicon's gloss for the root names, when any
//     does ("visiting" for visit; "generation … hate" -> "hate"), else all of them;
//   - English one of the word's OWN chips expresses (and, the, in, them, his …) — weave() adds
//     any it lacks, so nothing is invented and nothing is lost;
//   - its subject from the prefix/suffix (you, I, we; "he/they" only when the WEB wrote it),
//     and "[reflexive]" for the 𐤕 of the reflexive stem (vbs-hit).
// Dropped: shall/will/am, a/the/of/on/not/nor with no chip of this word behind them, pronouns
// no chip owns, "yourself". A function word (not, for, I, to them) keeps its English minus the
// auxiliaries. Machine text only — the Hebrew-order pass of merge-modforms --corpus.
const AUX_B = W('shall will would should may might must be is are was were been being have has had do does did can could am');
const PARTICLE = W('up out down off away forth back together');
const BE_DO = W('be is are was were been being am');
// joining words that are Hebrew words of their own (Gam, Kay, Ki, Ad …) — never a content word's
const JOINER = W('even though although because unless until till whether whenever wherever however therefore also indeed only just whoever whomever whatever whichever');
const REFLEX = W('myself ourselves yourself yourselves himself herself itself themselves');
const PRON_ALL = W('i me my mine myself we us our ours ourselves you your yours yourself yourselves thee thou thy thine ye he him his himself she her hers herself it its itself they them their theirs themselves');
const FN_POS = /^(prep|conj|nega|advb|prps|prde|prin|prin|inrg|intj|art)$/;
export function baseGloss(word, gloss, verseEng = '') {
  // weave() writes "- plural" again; an older run may have left it twice. Doubled words go too ("them them").
  const g0 = String(gloss || '').replace(/(?:\s*-\s*(?:plural|emphatic)(?:,\s*(?:plural|emphatic))*)+\s*$/i, '').replace(/\b(\w+)(?:\s+\1\b)+/gi, '$1').trim();
  const g = g0.replace(/\[[^\]]*\]/g, ' ');
  if (!word || g.includes('/') || /[\u{10900}-\u{1091F}]/u.test(g)) return g0;   // his lexicon gloss / his paleo placeholder: as written                            // a lexicon gloss ("guilt/iniquity") is his, as written
  // a word an older run mangled ("nOT" from "NOT") is lowered whole
  const toks = (g.match(/[A-Za-z][A-Za-z'’-]*/g) || []).map(t => /^[a-z]+[A-Z]/.test(t) ? t.toLowerCase() : t).filter(t => !/^(plural|emphatic)$/i.test(t));
  if (!toks.length) return g0;
  const low = t => t.toLowerCase().replace(/[’']s$/, '');
  if (word.isName || word.sn === 'H853' || FN_POS.test(word.pos || '')) {
    const k = toks.filter(t => !AUX_B.has(low(t)));
    return (k.length ? k : toks).join(' ');
  }
  const subjMod = word.mods.find(m => m.kind === 'subj' || m.kind === 'subj-suf');
  const isVerbW = /verb/i.test(word.pos || '') || !!subjMod;
  // a noun's "might" / "will" / "can" is a word: helpers are dropped from verbs only (be-forms from all)
  const isAux = t => { const w = low(t); return /n['’]t$/.test(w) || (AUX_B.has(w) && (isVerbW || BE_DO.has(w))); };
  const own = word.mods.filter(m => m.kind !== 'subj' && m.kind !== 'subj-suf' && m.eng);
  // 𐤋 vouches only for to/for — never "of" ("generation of those who hate me" -> "hate me")
  const expressed = t => own.some(m => m.inf ? /^(to|for)$/.test(low(t)) : m.eng.has(low(t)));
  const isContent = t => { const w = low(t); return PARTICLE.has(w) || (!LIGHT.has(w) && !JOINER.has(w) && !isAux(t) && !PRON_ALL.has(w)); };
  const root = word.comps.find(c => isRootCss(c.css));
  const lexW = String((root && root.translation) || '').toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').match(/[a-z]{3,}/g) || [];
  const close = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4));
  const contentIdx = toks.map((t, i) => isContent(t) ? i : -1).filter(i => i >= 0);
  const hit = new Set(contentIdx.filter(i => !PARTICLE.has(low(toks[i])) && lexW.some(l => close(low(toks[i]), l))));
  const keepContent = new Set(hit.size
    ? contentIdx.filter(i => hit.has(i) || (PARTICLE.has(low(toks[i])) && contentIdx.some(j => j < i && hit.has(j))))
    : contentIdx);
  // the subject: the WEB's own pronoun before the verb, else the prefix's person (I / we / you)
  let subj = '';
  const firstC = contentIdx.length ? contentIdx[0] : toks.length;
  if (subjMod) {
    const sw = toks.slice(0, firstC).find(t => subjMod.eng && subjMod.eng.has(low(t)) && /^(i|we|you|ye|thou|he|she|it|they)$/.test(low(t)));
    if (sw) subj = low(sw) === 'i' ? 'I' : low(sw);
    else {
      const pr = String(subjMod.pr || '');
      if (pr.startsWith('1')) subj = pr.includes('p') ? 'we' : 'I';
      else if (pr.startsWith('2') && (pr !== '2or3f' || /\b(you|your|yours|ye|thou|thee|thy)\b/i.test(verseEng))) subj = 'you';
    }
  }
  const seen = new Set();
  const body = [];
  const kept = [...keepContent];
  // each chip vouches for ONE English word — its own label if the chunk has it ("from"), else
  // the first it can mean: 𐤌 never lets both "of" and "from" through
  const claim = new Map();   // token index -> mod
  for (const m of own) {
    // the article on a participle reads "who" ("Blessed are those who mourn" -> "who mourn")
    const can = i => !claim.has(i) && !keepContent.has(i) && !REFLEX.has(low(toks[i])) && (m.inf ? /^(to|for)$/.test(low(toks[i])) : (m.eng.has(low(toks[i])) && !(m.label === 'the' && low(toks[i]) === 'those')) || (m.label === 'the' && /^(who|whoever|which)$/.test(low(toks[i]))));
    const lab = String(m.label || '').toLowerCase();
    let i = toks.findIndex((t, q) => can(q) && low(t) === lab);
    if (i < 0) i = toks.findIndex((t, q) => can(q));
    if (i >= 0) claim.set(i, m);
  }
  toks.forEach((t, i) => {
    if (keepContent.has(i)) { body.push(t); return; }
    if (isContent(t)) return;
    if (subjMod && i < firstC && low(t) === low(subj)) return;           // the subject goes first
    if (REFLEX.has(low(t))) return;                                        // "yourself": the stem's [reflexive], or another word's
    // a to / of inside one kept phrase ("came to pass", "shadow of death")
    if (/^(to|of)$/.test(low(t)) && kept.some(j => j < i) && kept.some(j => j > i) && !toks.slice(i + 1, Math.min(...kept.filter(j => j > i))).some(x => isContent(x))) { body.push(t); return; }
    if (claim.has(i)) body.push(t);
  });
  if (!body.some(t => isContent(t))) {
    // nothing of its own survived: the chunk minus its helpers
    // what a chip vouches for, plus a do/have/make verb the helpers hid ("who does" — 𐤏𐤔𐤄 is "do")
    let k = toks.filter((t, i) => claim.has(i) || (!(LIGHT.has(low(t)) && !/^(do|does|did|have|has|had)$/.test(low(t))) && !JOINER.has(low(t)) && !REFLEX.has(low(t)) && !PRON_ALL.has(low(t)) && !BE_DO.has(low(t)) && !/^(shall|will|would|should|must|may|might|can|could)$/.test(low(t)) && !/n['’]t$/.test(low(t))));
    if (!k.some(t => !claim.has(toks.indexOf(t)))) k = toks.filter(t => !isAux(t) && !JOINER.has(low(t)) && !REFLEX.has(low(t)) && !/^(the|a|an|of|not|nor|no)$/i.test(t));
    if (!k.length) return g0;
    return [subj, ...k.filter(t => low(t) !== low(subj))].filter(Boolean).join(' ');
  }
  // a sentence capital of the WEB's ("You shall …") is not the word's; a name / Heaven / I keep theirs
  const keepCap = t => NAME_ENG.has(low(t)) || REVERENT.has(t.replace(/[’']s$/, '')) || isNameTr(t) || /^[A-Z][a-z]*(?:a[a-z]){2,}$/.test(t);   // Alahayam, Yasharaal
  const cased = body.map(t => (/^[A-Z][a-z]/.test(t) && !keepCap(t)) ? lowerFirst(t) : t);
  // the stem's own chip: 𐤕 [Reflexive] (vbs-hit), [Causing] (vbs-hif) — modifications that exist
  const refl = word.comps.some(c => c.css === 'vbs-hit') ? '[reflexive]' : [word.comps.some(c => c.css === 'vbs-hif') && '[causing]', word.comps.some(c => c.css === 'vbs-nif') && '[passive]'].filter(Boolean).join(' ');
  // the stem sits on the verb itself: "to [causing] wise", "you [reflexive] bow down"
  const at = cased.findIndex(t => isContent(t));
  if (refl) cased.splice(at < 0 ? 0 : at, 0, refl);
  return [subj, ...cased].filter(Boolean).filter((t, i, a) => i === 0 || t.toLowerCase() !== a[i - 1].toLowerCase()).join(' ');   // "against (Moses) against" -> one
}

// ── NO NESTED GLOSSES (fieldy, 2026-10-22) ───────────────────────────────────────────────
// "lets clean up the double nesting -- that stemmed from a previous design decision thats not
// necessary granted the direction of my reader -- we can show english glosses instead of doubling
// the hebrew transliteration". Two shapes, ~190 verses:
//   1. the WEB's OWN parenthesis around Hebrew words — "HaIyar (the city) (HaGadawalah (between
//      the great))", "Yahawah (ThaYawashayainaw (don't save us) …)": the outer brackets are the
//      WEB's punctuation, the words inside are Hebrew words in order -> the brackets go, every
//      word keeps its own gloss;
//   2. a Hebrew word INSIDE a gloss — "Thamayamam (thamayam (complete / whole) blemish)",
//      "Ahayah (I hayah (come to pass))", "Yashar-Al (Yashar-Al/(Israel))" -> the inner word
//      shows its English only, and the outer word is not repeated: "(complete / whole blemish)".
// Which is which: the verse's ORIGINAL English (WEB / text_src) — a group whose words match one
// of its parentheses, or one standing after another gloss (a word has one gloss), is shape 1.
const _words = t => (String(t || '').toLowerCase().match(/[a-z]+/g) || []);
// nested, a ")" with nothing open, or a "(" never closed — all need unnest()
// a "(" belongs to the word right before it (Latin letters, a hyphenated name, or Paleo letters)
const GLOSS_OPEN = /[A-Za-z0-9'’\-\u{10900}-\u{1091F}]\s?$/u;
// a bracket group holding one word or nothing, (Alahayam) or (), is no aside; an English aside,
// (I speak as one beside himself.), is prose and stays
const LONE_GROUP = /^\(\s*[A-Za-z'’-]*\s*\)/;
export const hasNested = text => { const t = String(text || ''); let d = 0;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (ch === '(') { if (++d > 1) return true; if (!GLOSS_OPEN.test(t.slice(Math.max(0, i - 3), i)) && LONE_GROUP.test(t.slice(i))) return true; }   // a one-word group after ")" / punctuation: the WEB aside (he is God) left as (Alahayam)
    else if (ch === ')') { if (!d) return true; d--; } }
  return d !== 0; };
// The WEB's own "(" / ")" that the Hebrew-order pass carried around as punctuation ("Yaiqab (Jacob)):
// … (Matzarayam (…") — a bracket that is not the gloss of the word right before it — go.
function dropStrayBrackets(s) {
  const drop = new Set(), st = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') st.push({ i, gloss: st.length > 0 || GLOSS_OPEN.test(s.slice(Math.max(0, i - 3), i)) || !LONE_GROUP.test(s.slice(i)) });   // inside a group: the nesting pass decides; an English aside stays
    else if (s[i] === ')') { if (!st.length) drop.add(i); else { const o = st.pop(); if (!o.gloss) { drop.add(o.i); drop.add(i); } } }
  }
  for (const o of st) drop.add(o.i);   // never closed
  if (!drop.size) return s;
  return s.split('').map((ch, i) => drop.has(i) ? '' : ch).join('')   // UTF-16 units, as the indices are (paleo letters are 2 units).replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:!?])/g, '$1');
}
export function unnest(text, orig = '') {
  let s = String(text || '');
  if (!hasNested(s)) return s;
  s = dropStrayBrackets(s);
  const web = (String(orig || '').match(/\(([^()]*)\)/g) || []).map(x => _words(x)).filter(w => w.length);
  for (let guard = 0; guard < 20 && hasNested(s); guard++) {
    // the first top-level group that holds another
    let d = 0, a = -1, b = -1, deep = false;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') { if (d === 0) { a = i; deep = false; } else deep = true; d++; }
      else if (s[i] === ')' && d) { d--; if (d === 0 && deep) { b = i; break; } }
    }
    if (b < 0) break;
    const inner = s.slice(a + 1, b);
    const prev = s.slice(0, a).replace(/\s+$/, '');
    const iw = new Set(_words(inner));
    const isWeb = !/[A-Za-z0-9'’-]$/.test(prev) || web.some(w => w.filter(x => iw.has(x)).length >= Math.max(1, Math.ceil(w.length / 2)));
    if (isWeb) {   // shape 1: the WEB's brackets go
      s = s.slice(0, a) + inner.trim() + s.slice(b + 1);
      continue;
    }
    // shape 2: English only inside one gloss, the outer word not repeated
    const outerW = (prev.match(/([A-Za-z][A-Za-z'’-]*)$/) || ['', ''])[1];
    const outer = outerW.toLowerCase();
    // capitalisation carries what the inner word said (fieldy: "AHayah (I come to pass)"): when the
    // inner word is the root at the END of the outer one ("Ahayah (I hayah (…))"), the root takes
    // its capital — prefix A + root Hayah
    { const innerW = (inner.match(/^\s*[^()]*?\b([A-Za-z][A-Za-z'’-]*)\s*\(/) || ['', ''])[1].toLowerCase();
      if (innerW && outer.length > innerW.length && outer.endsWith(innerW)) {
        const cut = outerW.length - innerW.length;
        const recased = outerW.slice(0, cut) + outerW.charAt(cut).toUpperCase() + outerW.slice(cut + 1);
        const os = prev.length - outerW.length;                 // same length: a / b do not move
        s = s.slice(0, os) + recased + s.slice(os + outerW.length);
      } }
    let eng = inner;
    for (let k = 0; k < 10 && /\(/.test(eng); k++) eng = eng.replace(/([A-Za-z][A-Za-z'’-]*)?\s*\(([^()]*)\)/g, (m, w, g) => g.trim() || w || '');
    const same = t => !!outer && t.replace(/[^A-Za-z'’-]/g, '').toLowerCase() === outer;   // "Yashar-Al (Yashar-Al/Israel)" -> "(Israel)"
    eng = eng.split(/\s+/).map(t => t.split('/').filter(q => !same(q)).join('/')).filter(t => t && !same(t)).join(' ')
      .replace(/^[\s\/,;:]+/, '').replace(/[\s\/,;:]+$/, '').replace(/\s+/g, ' ').trim();
    if (!eng) eng = inner.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    s = s.slice(0, a) + '(' + eng + ')' + s.slice(b + 1);
  }
  return s.replace(/[ \t]{2,}/g, ' ');
}
/** The ORIGINAL English of every verse ("c|ch|v" -> text): text_src for canon 40+, the WEB
 *  (web-strongs.jsonl) for the OT — what unnest() checks a parenthesis against. */
export function loadOrigEnglish(cdb, dir) {
  const out = new Map();
  for (const r of cdb.prepare(`SELECT canon_id c, chapter ch, verse v, text_src t FROM verses WHERE corpus='ENG' AND canon_id > 39 AND text_src IS NOT NULL AND text_src != ''`).all())
    out.set(`${r.c}|${+r.ch}|${+r.v}`, r.t);
  const codeCanon = new Map(cdb.prepare(`SELECT DISTINCT code, canon_id FROM verses WHERE corpus='ENG' AND canon_id BETWEEN 1 AND 39`).all().map(r => [r.code, r.canon_id]));
  const f = ['web-strongs.jsonl', 'english-web-raw.jsonl'].map(x => path.join(dir, x)).find(existsSync);
  if (f) for (const line of readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue; let j; try { j = JSON.parse(line); } catch { continue; }
    const c = codeCanon.get(j.code); if (c) out.set(`${c}|${+j.chapter}|${+j.verse}`, j.text);
  }
  return out;
}

// ── NO LABEL A READER HAS TO DECODE (fieldy, 2026-10-03) ────────────────────────────────
// "I want readable glosses unless it is purely contextual — 'WaHaChazayaqaw (and take hold)'
// instead of 'WaHaChazayaqaw (take [and])'." weave() already writes every NEW gloss that way;
// this takes the [and] / [the·Plural] / [in·His] labels out of text written before it — his
// saved verses, and any text a later pass finds already in full form (mergeModforms skips a
// word that is done). The label's meaning goes into the English the way weave() puts it
// there: and / the / in / from / as / who / toward / his in front, "- plural" / "- emphatic"
// (context only: English has no word for them) behind. A bracket that is not a modification
// label — "[...]" a lacuna, an editor's note — is never touched.
const LABEL_ATOM = '(?:and|the|in|from|as|to|for|like|within him|𐤔|Toward|Plural|Emphatic|My|Our|Your \\(pl\\)|Your|His|Her|Their)';
const LABEL_RE = new RegExp(`\\s*\\[(${LABEL_ATOM}(?:·${LABEL_ATOM})*)\\]`, 'gu');
const ATOM_POSS = { my: 'my', our: 'our', your: 'your', 'your (pl)': 'your', his: 'his', her: 'her', their: 'their' };
const ATOM_PRS = { my: '1cs', our: '1cp', your: '2ms', 'your (pl)': '2mp', his: '3ms', her: '3fs', their: '3mp' };
const ATOM_PREP = { in: '𐤁', to: '𐤋', for: '𐤋', from: '𐤌', as: '𐤊', like: '𐤊', '𐤔': '𐤔' };
/** The English with the labels' meaning written into it — for a pair whose Hebrew word is not known. */
export function weaveAtoms(english, atoms) {
  const eng = String(english || '').replace(/\s+/g, ' ').trim();
  const ws = engWords(eng);
  const has = set => !!set && ws.some(w => set.has(w));
  const pre = [], notes = []; let conj = false;
  for (const a of atoms) {
    const k = String(a).toLowerCase();
    if (k === 'and') { conj = true; continue; }
    if (k === 'plural') { if (!isPluralEng(ws)) notes.push('plural'); continue; }
    if (k === 'emphatic') { notes.push('emphatic'); continue; }
    if (k === 'toward') { if (!has(W('to toward towards into unto'))) pre.push('toward'); continue; }
    if (k === 'the') { if (!has(ART)) pre.push('the'); continue; }
    if (ATOM_POSS[k]) { if (!has(PRS[ATOM_PRS[k]])) pre.push(ATOM_POSS[k]); continue; }
    if (ATOM_PREP[k]) { if (!has(PREP[ATOM_PREP[k]])) pre.push(k === '𐤔' ? 'who' : k); continue; }
    if (!eng.toLowerCase().includes(k)) pre.push(k);                       // "within him"
  }
  let body = eng;
  if (pre.length) {
    let p = pre.join(' ');
    const first = body.split(' ')[0] || '';
    const keepCap = first === 'I' || (!LIGHT.has(first.toLowerCase()) && (NAME_ENG.has(first.toLowerCase()) || REVERENT.has(first.replace(/[’']s$/, ''))));
    if (body && /^[A-Z]/.test(body) && !keepCap) { body = body[0].toLowerCase() + body.slice(1); p = p[0].toUpperCase() + p.slice(1); }
    body = body ? `${p} ${body}` : p;
  }
  if (conj) body = leadAnd(body);
  if (!notes.length) return body;
  return / - (?:plural|emphatic)(?:, (?:plural|emphatic))*$/.test(body) ? `${body}, ${notes.join(', ')}` : `${body} - ${notes.join(', ')}`;
}
/** Every "Form (english [Label·Label])" in a text -> "Form (woven english)". words = the
 *  verse's Hebrew words (a pair that is one of them is woven from its own modifications; any
 *  other from what its labels say). Works on rich text too. Returns { text, n }. */
export function unlabel(text, words = []) {
  const src = String(text || '');
  if (!src.includes('[')) return { text: src, n: 0 };
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const used = new Set();
  let n = 0;
  const out = src.replace(/((\d+)r?)?\b([A-Za-z][A-Za-z'’-]*)(\s*)\(((?:[^()]|\([^()]*\))*)\)/g, (m, mk, ord, w, sp, gl, at) => {
    // the word is taken even when its gloss has no label: the next same form is the next word
    let h = ord != null ? words.find(x => String(x.ord) === ord) : null;
    if (!h) h = words.find(x => !used.has(x) && norm(x.form) === norm(w)) || null;
    if (h) used.add(h);
    const atoms = [];
    const eng = gl.replace(LABEL_RE, (_, a) => { atoms.push(...a.split('·')); return ''; }).replace(/\s+/g, ' ').trim();
    if (!atoms.length) return m;
    n++;
    // his own word's modifications say more than the label did ("who dwell", "struck him");
    // a label the tokens do not carry any more is still written, from the label itself
    let g;
    if (h && !h.isName && h.mods.length) {
      g = weave(h, eng);
      const lost = atoms.filter(a => { const k = a.toLowerCase();
        if (k === 'and') return !/^and\b/i.test(g);
        if (k === 'plural' || k === 'emphatic') return !new RegExp(` - (?:[a-z]+, )*${k}\\b`).test(g) && !(k === 'plural' && isPluralEng(engWords(g)));
        return false; });
      if (lost.length) g = weaveAtoms(g, lost);
    } else g = weaveAtoms(eng, atoms);
    // the English right before the word already says it: "who HaImadayam (stand [the·Plural])"
    // -> "who HaImadayam (stand - plural)", not "(who stand - plural)"
    { const before = ((src.slice(Math.max(0, at - 40), at).match(/(?:^|[\s>“"‘(])((?:[A-Za-z]+\s+){1,3})$/) || [])[1] || '').toLowerCase().split(/\s+/).filter(Boolean);
      const first = (g.match(/^[A-Za-z]+/) || [])[0];
      if (before.length && first && before.includes(first.toLowerCase()) && LIGHT.has(first.toLowerCase()) && !eng.toLowerCase().startsWith(first.toLowerCase() + ' ') && g.length > first.length + 1)
        g = g.slice(first.length + 1); }
    // a sentence starts here: so does its gloss ("WaAInah (And I answered)")
    if (/^[a-z]/.test(g) && /(?:^|[.!?])["“‘'’”\s]*$/.test(src.slice(Math.max(0, at - 6), at))) g = g[0].toUpperCase() + g.slice(1);
    return `${mk || ''}${w}${sp}(${g})`;
  });
  return { text: out, n };
}
/** True when a reading text still carries a modification label inside a gloss (the gate). */
export const hasLabel = text => { const s = String(text || ''); if (!s.includes('[')) return false;
  for (const m of s.matchAll(/\b[A-Za-z][A-Za-z'’-]*\s*\(((?:[^()]|\([^()]*\))*)\)/g)) { LABEL_RE.lastIndex = 0; if (LABEL_RE.test(m[1])) return true; }
  return false; };

// ── CONCEPTS THE NT SHARES WITH THE OT (fieldy, 2026-10-01) ──────────────────────────────
// "geneaology is Thawaladahawath per Genesis 2, repent must be Nacham, 'baptize' must be
// 'Rachatz' -- these are not new made up concepts in the NT". lexicon/reading-concepts.json:
// an English word family, the Strong's whose root the reading text writes, and the Hebrew
// the verse may carry for it (Strong's numbers, or root letters for untagged words — the HEB
// edition's טְבִילָה has no Strong's). The parallel gate accepts the concept's root wherever
// the verse has one of those.
let CONCEPTS = null;
export function loadConcepts() {
  if (CONCEPTS) return CONCEPTS;
  let raw = {};
  try { raw = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'reading-concepts.json'), 'utf8')); } catch { raw = {}; }
  const consonants = p => [...String(p || '')].filter(ch => !'𐤀𐤅𐤉𐤄'.includes(ch)).join('');
  CONCEPTS = Object.entries(raw).filter(([k, v]) => !k.startsWith('_') && v && v.to).map(([k, v]) => ({
    name: k, re: new RegExp(v.en, 'i'), to: v.to, rootPaleo: ROOTS[v.to] || '', form: v.form || '',
    hebSn: new Set(v.hebSn || []), hebRoot: (v.hebRoot || []).map(consonants).filter(Boolean),
    matches(word) {
      if (word.sn && this.hebSn.has(word.sn)) return true;
      const root = (word.comps.find(c => isRootCss(c.css)) || {}).paleo || '';
      const rc = consonants(root);
      return !!rc && this.hebRoot.some(h => rc.includes(h));
    },
  }));
  return CONCEPTS;
}
/** The word the reading text writes for a concept: the verse word's and/the/preposition + the concept's root. */
export function conceptWord(word, concept) {
  const ri = word.comps.findIndex(c => isRootCss(c.css));
  const pre = (ri < 0 ? [] : word.comps.slice(0, ri)).filter(c => c.css === 'mod-conj' || c.css === 'mod-art' || (c.css === 'mod-prep' && PREP_TR[c.paleo]));
  const root = { paleo: concept.rootPaleo, css: 'root' };
  const rootForm = concept.form || formOf([root]);
  const lead = pre.map(c => c.css === 'mod-conj' ? 'Wa' : c.css === 'mod-art' ? 'Ha' : PREP_TR[c.paleo]).join('');
  if (word.sn === concept.to && !concept.form) return { ...word, concept: concept.name };   // the verse already has the word
  return { ...word, comps: [...pre, root], form: lead + rootForm, rootTr: rootForm.toLowerCase(), snTr: rootForm.toLowerCase(),
           sn: concept.to, mods: pre.map(c => modInfo(c, 'BHS')).filter(Boolean), concept: concept.name };
}

// ── HEBREW WORD ORDER (fieldy, 2026-10-01) ───────────────────────────────────────────────
// He chose the reading text of his own Genesis 2:7 for every verse from Genesis 3 on: every
// Hebrew word in its order, its English inside its brackets, nothing outside —
// "WaYaShalach (And sent) Alayaw (to him) Alayashai (Elisha) Malaak (a messenger) LaAmar
// (saying)". The input is the English-order text with its pairs already Hebrew words; each
// pair is put at its word's place. English no pair holds goes into the nearest pair's
// brackets of the same clause (never a name's). A Hebrew word with no English gets its
// lexicon gloss. Punctuation and quotation marks travel with their words; the verse's
// first opener and last closer stay first and last. Returns ok:false (caller keeps the
// English order) when the quotation marks would come out in a different order, or when
// most of the English found no Hebrew word (a free paraphrase).
// Adoni / Adonai: a title, not a name (interlinear gapWord)
const TITLE_SN = new Set(['H113', 'H136']);
export function interlinear(text, words, glossOf, opts = {}) {
  const out = { text, ok: false, why: '' };
  if (!text || !words.length) { out.why = 'no hebrew'; return out; }
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const squash = s => s.replace(/a+/g, 'a');   // Yashar-Al / Yasharaal
  const TOK = /((\d+)r?)?([A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’-]*)(\s*\(((?:[^()]|\([^()]*\))*)\))?|\s+|[^\sA-Za-zÀ-ɏ]/g;
  const used = new Set();
  // a pair already written as the display's joined word ("MawalaHaAlahayam") is its host word; the words joined into it
  // are taken with it (no separate pair for them) and the spelling is kept (2026-10-30)
  const CHAINS = joinedChains(words);
  const joinedHosts = new Set();
  const find = (w, ord) => {
    if (ord != null) { const x = words.find(h => String(h.ord) === ord); if (x && !used.has(x)) return x; }
    const n = norm(w); if (!n) return null;
    { const ch = CHAINS.get(n); if (ch && !used.has(ch.host)) { for (const x of ch.members) used.add(x); joinedHosts.add(ch.host); return ch.host; } }
    return words.find(h => !used.has(h) && norm(h.form) === n)
        || words.find(h => !used.has(h) && (h.rootTr === n || h.snTr === n))
        || (n.length >= 4 ? words.find(h => !used.has(h) && norm(h.form).endsWith(n)) : null)
        || words.find(h => !used.has(h) && h.isName && squash(norm(h.form)) === squash(n))
        // written with other proclitics ("HaSham" for the verse's WaSham): the same root, prefixes aside
        || (() => { const bare = n.replace(/^(?:wa|ha|ba|la|ka|ma|sha)+(?=[a-z]{2})/, '');
                    return bare !== n ? words.find(h => !used.has(h) && !h.isName && (h.rootTr === bare || h.snTr === bare)) || null : null; })()
        // a spelling a little off the token's ("dabarathay" / Dabarahathay): the closest unused word, >= 80% alike
        || (() => { if (n.length < 5) return null; let best = null, bs = 0;
                    for (const h of words) { if (used.has(h) || h.isName) continue; const f = norm(h.form); const sc = 1 - lev(n, f) / Math.max(n.length, f.length); if (sc > bs) { bs = sc; best = h; } }
                    return bs >= 0.8 ? best : null; })();
  };
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length]; }
  const els = [];
  let engWordsN = 0, residueN = 0;
  for (const m of text.matchAll(TOK)) {
    const t = m[0];
    if (/^\s+$/.test(t)) { els.push({ k: 'ws' }); continue; }
    if (m[3]) {
      const isPair = m[4] != null;
      const glossWords = isPair ? (m[5].match(/[A-Za-z]+/g) || []).length : 0;
      if (isPair) {
        engWordsN += (m[5].match(/[A-Za-z]+/g) || []).filter(x => !LIGHT.has(x.toLowerCase())).length;
        const h = find(m[3], m[2]);
        if (h) used.add(h);
        // a pair whose word is no word of this verse's tokens (its Hebrew word already stands
        // elsewhere: "YaThaQadashaw (be kept) qadash (holy)") is not shown as Hebrew — its
        // English joins the words around it. A name keeps its place.
        if (!h && (!/^[A-Z]/.test(m[3]) || norm(m[3]).length <= 1) && m[5].trim()) { for (const x of m[5].trim().split(/\s+/)) { if (!LIGHT.has(x.toLowerCase())) residueN++; els.push({ k: 'w', t: x }); } continue; }
        const gl = m[5].trim();
        // a name's brackets hold only its English name: never English from around it
        const isName = (h && h.isName) || gl === ''
          || (gl.match(/\b[A-Z][a-z'’-]+/g) || []).some(x => NAME_ENG.has(x.toLowerCase().replace(/[’']s$/, '')));
        // the Hebrew word shown is the TOKEN's: a pair still written as its bare root ("palal")
        // becomes the verse's word ("ThaThaPalalaw"), its modifications woven into the English
        if (h && joinedHosts.has(h)) { els.push({ k: 'item', h, form: m[3], gloss: gl, name: false }); continue; }
        if (h && !isName && norm(m[3]) !== norm(h.form)) { els.push({ k: 'item', h, form: h.form, gloss: weave(h, opts.baseline ? baseGloss(h, gl, text) : gl), name: false }); continue; }
        // a found word is written as its token's form ("athaw" -> "Athaw", "banath" -> "Banath")
        els.push({ k: 'item', h, form: (h && !isName && h.form) ? h.form : m[3], gloss: (opts.baseline && h && !isName && gl) ? weave(h, baseGloss(h, gl, text)) : gl, name: isName });
        continue;
      }
      // a bare Hebrew word (a name, Yahawah, Alahayam) or English
      const h = /^[A-Z]/.test(m[3]) ? find(m[3], m[2]) : null;
      if (h && (h.isName || norm(h.form) === norm(m[3]) || h.rootTr === norm(m[3]))) { used.add(h); els.push({ k: 'item', h, form: m[3], gloss: null, name: true }); continue; }
      if (/^[A-Z][a-z]*(?:a[a-z]){2,}$/.test(m[3]) && (NAME_TR.has(norm(m[3])) || /aa|ay|aw/.test(m[3]))) { els.push({ k: 'item', h: null, form: m[3], gloss: null, name: true }); continue; }   // a name the Hebrew spells otherwise (Kayapaa / Patarawas)
      if (!LIGHT.has(m[3].toLowerCase())) engWordsN++; if (!LIGHT.has(m[3].toLowerCase())) residueN++;   // a paraphrase leaves CONTENT words over
      els.push({ k: 'w', t: m[3] });
      continue;
    }
    els.push({ k: 'p', t });
  }
  const items = els.filter(e => e.k === 'item');
  if (!items.length) { out.why = 'no pairs'; return out; }
  if (!items.some(it => it.gloss !== null && !it.name)) { out.why = 'no glossed word'; return out; }
  if (engWordsN && residueN / engWordsN > (opts.maxResidue ?? 0.5)) { out.why = 'paraphrase'; return out; }
  // walk: residue words + punctuation onto items
  items.forEach((it, i) => { it.ei = i; it.lead = ''; it.trail = ''; it.pre = []; it.suf = []; });
  const glossed = it => it.gloss !== null && !it.name;
  let prev = null, buf = [], pendingLead = '';
  const CLAUSE = /^[,;:.!?—–…]$/;
  // a comma held for the next word (English inside a new quotation) does not travel backwards
  const flushTo = (target, where) => { if (!buf.length) return;
    if (where === 'suf') buf[buf.length - 1] = buf[buf.length - 1].replace(/[,;:—–]+$/, '');
    if (target) target[where].push(...buf.filter(Boolean)); buf = []; };
  const nearestGlossed = (from, dir) => { for (let i = from; i >= 0 && i < items.length; i += dir) if (glossed(items[i])) return items[i]; return null; };
  // English left over between two words whose Hebrew word the English never named: when a
  // Hebrew word with no English stands right after the previous word, the leftover is ITS
  // English ("Blessed are the gentle," → HaInawayam, not Asharay)
  const gapItems = [];
  const stem4 = x => x.toLowerCase().replace(/[^a-z]/g, '').slice(0, 4);
  const glossNames = (x, b) => { const g = ((x.comps.find(c => isRootCss(c.css)) || x.comps[x.comps.length - 1] || {}).translation || '') + ' ' + (glossOf ? glossOf(x) || '' : '');
    const gs = new Set((String(g).toLowerCase().match(/[a-z]+/g) || []).map(stem4)); return b.some(w => w.length > 1 && gs.has(stem4(w))); };
  const gapWord = (j, force) => {
    if ((!prev || !prev.h) && !force) return null;
    if (!force && !buf.some(w => !LIGHT.has(w.toLowerCase()))) return null;
    let bound = Infinity;
    for (let q = j; q < els.length; q++) if (els[q].k === 'item' && els[q].h) { bound = els[q].h.ord; break; }
    const lo = prev && prev.h ? prev.h.ord : -Infinity;
    // a TITLE is a word, not a name: Adoni / Adonai addressed to a person ("Sir", "my lord") takes
    // the English the verse leaves for it — never the word before (fieldy, 2026-10-29, John 4:15
    // "Alayaw (Sir him)": "something ive had to fix more than once, i want it fixed everywhere")
    const cands = words.filter(x => !used.has(x) && (!x.isName || TITLE_SN.has(x.sn)) && x.sn !== 'H853' && x.ord > lo && x.ord < bound).sort((a, b) => a.ord - b.ord);
    // the word whose gloss the English names ("afterwards" -> WaAcharay "after"); forced, only a
    // single candidate or a named one — never a guess between several
    let w = cands.find(x => glossNames(x, buf)) || null;
    if (!w && (!force || cands.length === 1)) w = cands[0] || null;
    if (!w) return null;
    used.add(w);
    // a title's English is written as the verse has it ("Sir" already says "my lord": no "my Sir")
    const gl = w.isName ? buf.join(' ') : weave(w, opts.baseline ? baseGloss(w, buf.join(' '), text) : buf.join(' '));
    const gi = { k: 'item', h: w, form: w.form, gloss: gl, name: false, lead: '', trail: '', pre: [], suf: [], ei: (prev ? prev.ei : -1) + 0.5, gap: true };
    gapItems.push(gi); buf = [];
    return gi;
  };
  for (let j = 0; j < els.length; j++) {
    const e = els[j];
    if (e.k === 'ws') continue;
    // baseline: a leftover helper ("to them", "for I", "your") belongs to another Hebrew word
    // or to none — it is dropped, never stuffed into a neighbour's brackets
    if (e.k === 'w') { if (opts.baseline && (LIGHT.has(e.t.toLowerCase()) || AUX_B.has(e.t.toLowerCase()))) continue; buf.push(e.t); continue; }
    if (e.k === 'p') {
      const nx = els[j + 1];
      const before = j === 0 || els[j - 1].k === 'ws' || (els[j - 1].k === 'p' && /^[“‘"'(\[—–]$/.test(els[j - 1].t));
      const opener = /^[“‘(\[]$/.test(e.t) || (/^["']$/.test(e.t) && before && nx && (nx.k === 'w' || nx.k === 'item' || (nx.k === 'p' && /^[“‘"']$/.test(nx.t))));
      if (opener) {
        if (buf.length) { const tgt = (prev && glossed(prev)) ? prev : (nearestGlossed(prev ? prev.ei : 0, -1) || nearestGlossed(prev ? prev.ei + 1 : 0, 1)); flushTo(tgt, tgt === prev ? 'suf' : 'pre'); }
        pendingLead += e.t; continue;
      }
      // closer / clause punctuation: residue so far belongs to the item before it (a saved verse's
      // opening aside, "And indeed,", goes to the unnamed word it names — WaGam)
      if (buf.length) { const gi = gapWord(j, !opts.baseline && !prev); if (gi) { if (!prev || pendingLead) { gi.lead = pendingLead; pendingLead = ''; } prev = gi; } }   // an opener before its English is ITS lead (“Sir,)
      // English after an opening quotation mark belongs INSIDE the quotation: it waits for the next
      // word instead of joining the word before the quote ("to him, “Now, go" -> Lak (Now, go), not
      // Alayaw (to him Now) — the shape of "Alayaw (Sir him)", 2026-10-29)
      if (buf.length && /[“‘"'(\[]/.test(pendingLead) && /^[,;:—–]$/.test(e.t)) { buf[buf.length - 1] += e.t; continue; }
      if (buf.length) {
        const tgt = (prev && glossed(prev)) ? prev : (nearestGlossed(prev ? prev.ei : -1, -1) || nearestGlossed(prev ? prev.ei + 1 : 0, 1));
        if (tgt) { const wh = prev && tgt.ei <= prev.ei ? 'suf' : 'pre'; flushTo(tgt, wh); }
      }
      if (prev) prev.trail += e.t; else pendingLead += e.t;
      continue;
    }
    // an item
    // "of" (and an "of the" run) is the construct of the word BEFORE it — "HaSham (the name of)
    // Amaw" — when no punctuation stands between (fieldy, 2026-10-22: stray words "appropriately
    // contextually correctly consumed into a gloss")
    if (buf.length && /^of$/i.test(buf[0]) && prev && glossed(prev) && !prev.trail) prev.suf.push(buf.shift());
    // English between two words with an unnamed Hebrew word between them is THAT word's ("… to
    // Mashah" where the Hebrew has 𐤀𐤋): saved verses (not baseline, which drops helpers)
    if (buf.length && !opts.baseline && e.h) { const gi = gapWord(j, true); if (gi) { prev = gi; gi.lead = pendingLead; pendingLead = ''; } }
    if (buf.length) {
      // English right before a word is that word's ("and the" + HaAretz); before a name it goes
      // to the word before the name, or else the one after it
      let nextSame = null;
      if (!glossed(e)) for (let q = j + 1; q < els.length; q++) { const x = els[q]; if (x.k === 'p' && CLAUSE.test(x.t)) break; if (x.k === 'item' && glossed(x)) { nextSame = x; break; } }
      const tgt = glossed(e) ? e : (nextSame || nearestGlossed(e.ei - 1, -1) || nearestGlossed(e.ei + 1, 1));
      if (tgt) flushTo(tgt, tgt.ei < e.ei ? 'suf' : 'pre'); else buf = [];
    }
    e.lead = pendingLead; pendingLead = '';
    prev = e;
  }
  if (buf.length) { const gi = gapWord(els.length); if (gi) prev = gi; }
  if (buf.length) { const tgt = (prev && glossed(prev)) ? prev : nearestGlossed(items.length - 1, -1); if (tgt) flushTo(tgt, 'suf'); else buf = []; }
  const itemsE = [...items, ...gapItems].sort((a, b) => a.ei - b.ei);
  if (pendingLead && prev) prev.trail += pendingLead;
  // Hebrew words no pair took: their lexicon gloss
  const extra = [];
  const usedOrds = new Set([...used].map(h => h.ord));
  for (const h of words) if (!used.has(h)) {
    // a name the English does not have: shown with its English name ("LaDawad (of David)", the
    // psalm titles) — unless it stands beside a name that is there (part of it: Tzapanath-Painach)
    if (h.isName) {
      const en = nameEnglish(h.rootTr) || nameEnglish(h.snTr);
      if (!en || words.some(x => x.isName && usedOrds.has(x.ord) && Math.abs(x.ord - h.ord) <= 2)) continue;
      extra.push({ k: 'item', h, form: h.form, gloss: weave(h, en), name: true, lead: '', trail: '', pre: [], suf: [], ei: -1, added: true });
      continue;
    }
    const g = glossOf ? glossOf(h) : '';
    extra.push({ k: 'item', h, form: h.form, gloss: g || null, name: !!h.isName || !g, lead: '', trail: '', pre: [], suf: [], ei: -1, added: true });
  }
  // order: Hebrew ordinal; a pair whose word was not found stays after the item before it
  const all = [...itemsE, ...extra];
  let lastOrd = 0;
  for (const it of itemsE) { if (it.h) lastOrd = it.h.ord; it.key = it.h ? it.h.ord : lastOrd + 0.5; }
  for (const it of extra) it.key = it.h.ord;
  const ordered = all.slice().sort((a, b) => a.key - b.key || (a.ei - b.ei));
  // A QUOTATION opens on the first of its words in Hebrew order and closes on the last:
  // "LaAmar (saying), “Lachamanaw (our own bread) NaAkal (we will eat) …”" — the span is the
  // English words from the opener to its closer.
  const pos = new Map(ordered.map((it, i) => [it, i]));
  for (let i = 0; i < itemsE.length; i++) {
    const X = itemsE[i];
    if (!/[“‘"']/.test(X.lead)) continue;
    let k = i; while (k < itemsE.length && !/[”’"']/.test(itemsE[k].trail)) k++;
    if (k >= itemsE.length) k = itemsE.length - 1;
    const S = itemsE.slice(i, k + 1).filter(it => pos.has(it));
    if (!S.length) continue;
    const firstS = S.reduce((a, b) => (pos.get(b) < pos.get(a) ? b : a)), lastS = S.reduce((a, b) => (pos.get(b) > pos.get(a) ? b : a));
    let head = firstS;
    // Hebrew words the English had no word for, right before the quotation, open it ("Ap Kay")
    for (let q = pos.get(head) - 1; q >= 0 && (ordered[q].added || ordered[q].gap) && !ordered[q].trail; q--) head = ordered[q];
    if (head !== X) { const l = X.lead; X.lead = head.lead; head.lead = l; }
    if (/[”’"']/.test(itemsE[k].trail) && lastS !== itemsE[k]) { const t = itemsE[k].trail; itemsE[k].trail = lastS.trail; lastS.trail = t; }
    i = k;
  }
  // a sentence's end mark (. ; : ? !) closes the last of its words in Hebrew order
  { let st = 0;
    for (let i = 0; i < itemsE.length; i++) {
      const m = /^([.;:!?]+)$/.exec(itemsE[i].trail);
      if (!m) continue;
      const S = itemsE.slice(st, i + 1).filter(it => pos.has(it)); st = i + 1;
      if (!S.length) continue;
      const lastS = S.reduce((a, b) => (pos.get(b) > pos.get(a) ? b : a));
      if (lastS !== itemsE[i] && !/[.;:!?]/.test(lastS.trail)) { itemsE[i].trail = ''; lastS.trail = lastS.trail.replace(/[,]+$/, '') + m[1]; }
    } }
  // the verse's first opener and its final punctuation stay at the ends
  const firstE = itemsE[0], lastE = itemsE[itemsE.length - 1], firstH = ordered[0], lastH = ordered[ordered.length - 1];
  if (firstE !== firstH && firstE.lead && !firstH.lead) { firstH.lead = firstE.lead; firstE.lead = ''; }
  if (lastE !== lastH && /[.!?]/.test(lastE.trail)) { const t = lastE.trail; lastE.trail = lastH.trail; lastH.trail = t; }
  const dedupe = g => { const t = g.split(' '); const out2 = [];
    for (let i = 0; i < t.length; i++) { const w = t[i].toLowerCase(); if (/^(the|and|in|of|to|a|an)$/.test(w) && (opts.saved ? (out2.length && out2[out2.length - 1].toLowerCase() === w) : out2.slice(-3).some(x => x.toLowerCase() === w))) continue; out2.push(t[i]); }
    return out2.join(' '); };
  const render = it => {
    let g = dedupe([...it.pre, it.gloss || '', ...it.suf].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim());
    if (it.h && hasConj(it.h) && /^Wa/.test(it.form) && (it.gloss !== null || it.pre.length || it.suf.length)) g = leadAnd(g, !!opts.saved);
    const body = it.gloss === null && !it.pre.length && !it.suf.length ? it.form : `${it.form} (${g})`;
    return it.lead + body + it.trail;
  };
  // the verse starts a sentence: its first gloss does too ("WaYaShalach (And sent)")
  { const f = ordered.find(it => it.gloss !== null || it.pre.length);
    if (f && f === ordered[0]) { if (f.pre.length) f.pre[0] = f.pre[0][0].toUpperCase() + f.pre[0].slice(1); else if (f.gloss) f.gloss = f.gloss[0].toUpperCase() + f.gloss.slice(1); } }
  let res = ordered.map(render).join(' ').replace(/\s+([,.;:!?”’)])/g, '$1').replace(/\s+/g, ' ').trim().replace(/^[,;:]+\s*/, '');
  if (opts.baseline) res = res.replace(/([,;:])(?:\s*[,;:])+/g, '$1').replace(/[,;:]\s*([.!?])/g, '$1').replace(/^[,;:]\s*/, '');   // ",," left by dropped helpers
  const quotes = s => (s.replace(/\((?:[^()]|\([^()]*\))*\)/g, '').replace(/(?<=[A-Za-z])[’'](?=[A-Za-z])/g, '').match(/[“”‘’"]/g) || []).join('');   // "Yahawah’s" is an apostrophe, not a quote
  if (quotes(res) !== quotes(text)) { out.why = 'quotes'; return out; }
  out.text = res; out.ok = true;
  return out;
}

// ── "Wa" LEADS (fieldy, 2026-10-01: "WaYaBawaa (So and came) -> 'And so came' let 'Wa' lead
// all context its used in") ─────────────────────────────────────────────────────────────
// A word carrying the conjunction 𐤅 starts its English with "and": an "and" found later in
// the gloss moves to the front, a leading "but" gives way to it, everything else stays
// ("And so came", "and Joseph"). A sentence's capital moves to "And".
export function leadAnd(g, keepBut = false) {
  let s = String(g || '').replace(/\s+/g, ' ').trim();
  if (!s) return 'and';
  const cap = /^[A-Z]/.test(s);
  let t = s.split(' ');
  const ai = t.findIndex(w => /^and$/i.test(w));
  if (ai === 0) t.shift(); else if (ai > 0) t.splice(ai, 1);
  if (t.length && /^but$/i.test(t[0])) { if (keepBut) return s; t.shift(); }   // his saved "but" stays — it carries the 𐤅 itself
  if (t.length && cap) {
    const first = t[0];
    const keep = first === 'I' || (!LIGHT.has(first.toLowerCase()) && (NAME_ENG.has(first.toLowerCase()) || REVERENT.has(first.replace(/[’']s$/, ''))));
    if (!keep) t[0] = lowerFirst(first);
  }
  return [cap ? 'And' : 'and', ...t].join(' ');
}
export const hasConj = word => !!word && word.mods.some(m => m.kind === 'pre' && m.label === 'and');

// ── THE TEXT MATCHES THE TOKENS (fieldy, Matthew 5:5: "my tokens support what it should be
// lets make the text match it") ──────────────────────────────────────────────────────────
// A word with no modification reads as its chip reads — his curated gloss — not the English
// that happened to stand there: "Hamah (they / them)", not the root-keyed lexicon's
// 𐤄𐤌𐤄 "great uproar" (H1993) the live re-gloss put on H1992. curatedOf(word) decides
// (merge-modforms: the word's own lexicon entry unless that spelling is another common
// word's root, else its chip). Every pair whose Hebrew word is known and unmodified.
export function curatePairs(text, words, curatedOf) {
  if (!text || !words.length || !curatedOf) return text;
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const used = new Set();
  return text.replace(/((\d+)r?)?\b([A-Za-z][A-Za-z'’-]*)(\s*)\(([^()]*)\)/g, (m, mk, ord, w, sp, gl) => {
    let h = ord != null ? words.find(x => String(x.ord) === ord) : null;
    if (!h) { const n = norm(w); h = words.find(x => !used.has(x) && norm(x.form) === n) || null; }
    if (!h) return m;
    used.add(h);
    if (h.mods.length || h.isName || !gl.trim() || norm(w) !== norm(h.form)) return m;
    if ((gl.match(/\b[A-Z][a-z'’-]+/g) || []).some(x => NAME_ENG.has(x.toLowerCase()))) return m;   // a name's / the divine names' gloss (God, Jesus) stays
    const c = curatedOf(h);
    return c ? `${mk || ''}${w}${sp}(${c})` : m;
  });
}

// ── THE MECHANICAL BASELINE (fieldy, 2026-11-18) ───────────────────────────────────────────
// "for untouched verses there should be verification that the english is exactly of the form of the hebrew
// 'WaHaShabathathay () Kal-Mashawashah () Chagah ()' -- lets keep only simple mathematical glosses
// WaHaShabathathay (And [causing] rest of) that I should be able to easily pivot around" / "BaIthaw (grain in its
// time) -- grain has nothing to do with Ba Ith or the w suffix".
// A verse = its Hebrew words in order, grouped as the display draws them (a particle joined onto the next word; two
// words across a maqaf as one, with a hyphen). A word's gloss = its chips in order: each modification's label
// (lexicon/baseline-gloss-labels.json, his to pivot), the head's own gloss (headGloss: his lexicon/homograph, else
// the root's paleo as the placeholder he fills). No English from any other source.
let _LABELS = null;
export function loadBaselineLabels() {
  if (_LABELS) return _LABELS;
  try { _LABELS = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'baseline-gloss-labels.json'), 'utf8')); } catch { _LABELS = {}; }
  delete _LABELS._comment;
  return _LABELS;
}
const PARTICLE_CSS = /^mod-(conj|art|prep|nega|inrg|intj|advb|prde|prps)$/;
/** One modification chip as a gloss word: his table first ("css|label", then "css"), else a particle as its chip
 *  reads ("And", "in"), a grammar mark in brackets, lower case ("[causing]", "[hers · feminine]"). */
export function chipLabel(c, labels = loadBaselineLabels()) {
  const raw = String(c.translation || '').trim();
  const k1 = `${c.css}|${raw}`;
  // his own wording for this modification (Translation Studio > Modifiers, lexicon/modifier-labels.json, 2026-12-24) comes first,
  // written the way its baked label is: a word for a particle or a table word ("of", "my"), else in square brackets
  const his = ML.labels()[ML.keyOf(c)];
  if (his) {
    const t = his.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    const table = Object.prototype.hasOwnProperty.call(labels, k1) ? labels[k1] : labels[c.css];
    if (PARTICLE_CSS.test(c.css || '') || (table !== undefined && !/\[/.test(table))) return t;
    const inner = `[${t.toLowerCase().replace(/\bi\b/g, 'I')}]`;
    return hasLabel(`Word (${inner})`) ? inner.slice(1, -1) : inner;   // "[to]", "[and]" are the retired label style the gate refuses
  }
  if (Object.prototype.hasOwnProperty.call(labels, k1)) return labels[k1];
  if (Object.prototype.hasOwnProperty.call(labels, c.css)) return labels[c.css];
  if (!raw) return '';
  // no round bracket inside a gloss: the reader and the gates read "(f)" as a gloss of its own ("[plural (f)]" -> "[plural f]")
  const flat = x => x.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  // a particle reads as its word, never bracketed ("[and]" -> "and")
  // (a second whole word fused in front, 𐤌𐤍 + 𐤀𐤉 "from Where", is a word too)
  if (PARTICLE_CSS.test(c.css || '') || (c.css === 'root' && !/^\[/.test(raw))) return flat(raw.replace(/\([^()]*\)/g, ' ').replace(/^\[|\]$/g, '')) || flat(raw.replace(/^\[|\]$/g, ''));
  const inner = flat(raw.replace(/^\[|\]$/g, ''));
  return inner ? `[${inner.toLowerCase().replace(/\bi\b/g, 'I')}]` : '';
}
/** The chip that IS the word: the one spelling the Strong's number's own root; else its root chip; else (a particle, which has
 *  no root chip) the last chip that is no suffix. Never "the first preposition": in 𐤌𐤀𐤇𐤓𐤉 that is the prefix 𐤌, not acharei. */
export const headOf = w => {
  const c = w.comps, r = w.sn && ROOTS[w.sn], own = c.filter(x => !isSuffixCss(x.css));
  const first = c.find(x => isRootCss(x.css));
  if (first && first.css === 'mod-nmpr') return first;   // a name heads its word
  return (r && own.findLast(x => x.paleo === r || x.true_root === r)) || first || c.find(x => x.true_root) || own[own.length - 1] || c[c.length - 1];
};
// HIS HOMOGRAPH FOR A WORD — THE ONE COPY (fieldy 2026-12-24, Deut 22:20 "WaAm-Amath (And mother truth)": the "Am -> mother"
// bug of 2026-10-14 back again). A particle that is a word of its own (𐤀𐤌 H518, 𐤏𐤌, 𐤊𐤉 …) has no `root` chip, and the old
// lookup then used ALL the word's letters: bare 𐤀𐤌 found "𐤀𐤌_H518", but with a prefix it asked for "𐤅𐤀𐤌_H518", found nothing
// and fell to the spelling's gloss (𐤀𐤌 "mother", which is H517's). The key is the HEAD's letters and the Strong's number's
// own root — never the prefixes. verify-site-verses.mjs checks it on every verse.
// Order as server.js reGlossOne: <paleo>_H###, then <paleo>_<part of speech>.
const POS_LONG = { prep: 'preposition', conj: 'conjunction', art: 'article', nega: 'negative', inrg: 'interrogative' };
export const tidyGloss = g => String(g || '').replace(/\[[^\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\/]+|[\s\/]+$/g, '').trim();
export function makeHomographs(HOMO, SNROOTS) {
  const real = g => { const t = tidyGloss(g); return t && !/^[\u{10900}-\u{1091F}\s\/]*$/u.test(t) ? t : ''; };
  return (w, head = headOf(w)) => {
    const sns = w.sn ? [...new Set([w.sn, w.sn.replace(/[a-z]$/, '')])] : [];
    const keys = [...new Set([head && head.true_root, head && head.paleo, w.comps.map(c => c.paleo).join(''), ...sns.map(sn => SNROOTS[sn])].filter(Boolean))];
    for (const k of keys) for (const sn of sns) { const g = real(HOMO[`${k}_${sn}`]); if (g) return g; }
    const pl = POS_LONG[(w.pos || '').replace(/^.*\b(prep|conj|art|nega|inrg)\b.*$/, '$1')];
    if (pl) for (const k of keys) { const g = real(HOMO[`${k}_${pl}`]); if (g) return g; }
    return '';
  };
}
// COMPOUND NAMES (lexicon/compound-hyphenation.json, the live entries): "Yasharaal" -> "Yashar-Al" (behind any proclitics),
// and the Strong's numbers whose name the text may write as two words (H1774 𐤃𐤉 𐤆𐤄𐤁 "Day-Zahab")
let _CMP = null;
function compounds() {
  if (_CMP) return _CMP;
  _CMP = { re: null, to: new Map(), sns: new Map() };
  try {
    const allow = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'compound-hyphenation.json'), 'utf8'));
    const live = Object.values(allow).filter(r => r && r.to && r.from && !r.skip);
    for (const r of live) { _CMP.to.set(r.from, r.to); if (r.sn) _CMP.sns.set(String(r.sn), r.to); }
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (live.length) _CMP.re = new RegExp(`^((?:Wa|Ha|La|Ba|Ka|Ma|Sha|Mi)*)(${live.map(r => esc(r.from)).sort((a, b) => b.length - a.length).join('|')})$`);
  } catch { /* no allowlist */ }
  return _CMP;
}
/** A word's spelling with its compound name hyphenated as fix-name-forms writes it ("LaYasharaal" -> "LaYashar-Al"). */
export function hyphenatedForm(f) {
  const C = compounds();
  return C.re ? String(f).replace(C.re, (m, pre, name) => pre + (C.to.get(name) || name)) : f;
}
/** The name of a compound written as several words of one Strong's ("Day-Zahab"), from each word's head. */
const headForm = w => formOf([{ ...headOf(w), css: 'root' }]);
/** [{form, words, gloss}] — the verse's words grouped as drawn. headGloss(word, headChip) -> string.
 *  (fieldy 2026-12-11, Deut 1:1: "connect linked terms based on the underlying hebrew ... Al-Kal-Yashar-Al (to every
 *  Israel)" / "Zahab ... this is a name possibly 'Dayazahab'") — a particle or a maqaf joins the next word, a NAME too;
 *  the words of one compound name (one Strong's, written as two words: 𐤃𐤉 𐤆𐤄𐤁 H1774) are one name, "WaDay-Zahab". */
export function mechanicalPairs(words, headGloss, labels = loadBaselineLabels()) {
  const C = compounds();
  const glossOfWord = w => {
    const head = headOf(w);
    return w.comps.map(c => c === head ? headGloss(w, head) : chipLabel(c, labels)).filter(Boolean).join(' ');
  };
  // (fieldy 2026-12-14, Judges 6:11 "Abay (𐤀𐤁𐤉𐤄𐤏𐤆𐤓𐤉) Haizaray (𐤄𐤏𐤆𐤓𐤉)": "I dont want any english glosses treated as two or
  // more words when there is only one strongs number for it") — the compound list vouches for the number, whatever the
  // words are tagged: אבי העזרי "Abiezrite" is a gentilic (adjv), not nmpr, and was left as two words. Repetitions of one
  // number ("Babylon, to Babylon", "dying you shall die") are not on the list and stay apart.
  const sameName = (a, b) => !!(a.sn && a.sn === b.sn && C.sns.has(a.sn));
  // one unit = one word, or the words of one compound name (glossed once, with the compound's name)
  const units = [];
  for (let k = 0; k < words.length; k++) {
    const u = [words[k]];
    while (k < words.length - 1 && sameName(words[k], words[k + 1]) && !(words[k].joinNext && !words[k].maqafAfter)) { u.push(words[k + 1]); k++; }
    units.push(u);
  }
  // a compound unit is written as its name (the allowlist's spelling, "Bayath-Al" — the first word's chip may already
  // hold the whole restored name, "LaBayathaal" + "Al") behind the first word's prefixes; a word after the name's own
  // head (a suffix on the last part) keeps the words as they are, hyphenated
  const unitName = u => {
    const last = u[u.length - 1], lh = headOf(last);
    if (last.comps[last.comps.length - 1] !== lh) return null;
    const first = u[0], pre = first.comps.slice(0, first.comps.indexOf(headOf(first)));
    return (pre.length ? medialForm(pre) : '') + (C.sns.get(first.sn) || u.map(headForm).join('-'));
  };
  const unitForm = u => u.length === 1 ? hyphenatedForm(u[0].form) : (unitName(u) || u.map(w => w.form).join('-'));
  const unitMedial = u => u.length === 1 ? medialForm(u[0].comps) : unitForm(u) + '-';
  const glossOfUnit = u => {
    if (u.every(w => w.en !== undefined)) return u.map(w => w.en).filter(Boolean).join(' ');   // its English in this verse (withOwnEnglish)
    if (u.length === 1) return glossOfWord(u[0]);
    // the compound's own name: one head for all its words, their modifications around it
    const heads = u.map(headOf);
    const name = C.sns.get(u[0].sn) || hyphenatedForm(u.map(headForm).join('-'));
    const merged = { ...u[u.length - 1], isName: true, compoundForm: name, comps: u.flatMap(w => w.comps) };
    const out = [];
    u.forEach((w, i) => {
      for (const c of w.comps) {
        if (c === heads[i]) { if (i === u.length - 1) out.push(headGloss(merged, c)); }
        else out.push(chipLabel(c, labels));
      }
    });
    return out.filter(Boolean).join(' ');
  };
  const groups = [];
  for (let k = 0; k < units.length; k++) {
    const g = [units[k]];
    // a particle or a maqaf joins the next word ("Kal-Mashawashah", "Al-Kal-Yashar-Al") — a name included (it was
    // kept apart until 2026-12-11: Haggai 2:18 "Hayakal-Yahawah" had come out "Hayakal-Hayakal" in the name passes —
    // a divine head glossed "(Temple)"; every name now carries a gloss of its own and those passes skip a joined word)
    while (k < units.length - 1) {
      const a = units[k][units[k].length - 1];
      if (a.maqafAfter || a.joinMaqaf || a.joinNext) { g.push(units[k + 1]); k++; continue; }
      break;
    }
    let form = '';
    for (let i = 0; i < g.length; i++) {
      const u = g[i], last = u[u.length - 1];
      if (i === g.length - 1) form += unitForm(u);
      else form += (last.maqafAfter || last.joinMaqaf) ? unitForm(u) + '-' : unitMedial(u);
    }
    groups.push({ form, words: g.flat(), gloss: g.map(glossOfUnit).filter(Boolean).join(' ') });
  }
  return groups;
}
/** A book translated from its own Hebrew word by word (fieldy 2026-12-27, Jasher: "I want the text available in my BLD reader"):
 *  lexicon/heb-ai-readings/<canon>.json with "baseline": true holds each word's English in ITS verse (`en`); its untouched
 *  verses are written with that instead of the lexicon gloss / placeholder. Only when the verse's words are the words read. */
const _OWN = new Map();
export function withOwnEnglish(b, c, v, words) {
  if (!_OWN.has(b)) { let d = null; try { const t = readFileSync(path.join(__dirname, 'lexicon', 'heb-ai-readings', `${b}.json`), 'utf8'); if (/"baseline":\s*true/.test(t.slice(0, 2000))) d = JSON.parse(t).readings; } catch { /* none */ }
    if (d) { const n = new Map(); for (const k of Object.keys(d)) { const q = k.slice(0, k.lastIndexOf('|')); n.set(q, (n.get(q) || 0) + 1); } d = { r: d, n }; }
    _OWN.set(b, d); }
  const own = _OWN.get(b); if (!own || !words.length) return words;
  const at = `${+c}|${+v}`, n = own.n.get(at) || 0;
  const L = x => String(x || '').replace(/[^\u{10900}-\u{10915}]/gu, '');
  if (words.some((w, i) => !(w.ord > (i ? words[i - 1].ord : 0)) || L((own.r[`${at}|${w.ord}`] || {}).w) !== L(w.raw))) return words;
  let from = 1;
  return words.map((w, i) => {   // a one-letter word joined into the next one brings its English along
    const to = i === words.length - 1 ? n : w.ord, en = []; for (let o = from; o <= to; o++) en.push(own.r[`${at}|${o}`].en);
    from = to + 1; return { ...w, en: en.filter(Boolean).join(' ') };
  });
}
/** The verse's own punctuation and quotation marks (lexicon/heb-punctuation/<canon>.json: read verse by verse by an AI on the
 *  Hebrew, or set by fieldy — heb-punct/README.md), keyed by token ordinal; null = none stored. c, v = the tokens' numbering. */
const _PUNCT = new Map();
export function punctFor(b, c, v) {
  if (!_PUNCT.has(b)) { let d = null; try { d = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'heb-punctuation', `${b}.json`), 'utf8')); } catch { /* no marks for this book */ }
    _PUNCT.set(b, d && d.verses && (!d.source || d.source === (b <= 39 ? 'BHS' : 'HEB')) ? d.verses : {}); }
  return _PUNCT.get(b)[`${+c}:${+v}`] || null;
}
// (fieldy 2026-12-25, Luke 11: "The prayer is not in quotes") an untouched verse carries the marks its Hebrew was given:
// "KaAshar (…): “‘Abanaw (father [our]) …". They stand AROUND the pairs — never a word outside one (the FORM gate). Marks
// inside a joined word: an opener goes before it, the rest after it. No stored marks -> the verse ends with a full stop.
export const mechanicalText = (groups, marks = null) => {
  if (!marks) return groups.map(p => `${p.form} (${p.gloss})`).join(' ') + (groups.length ? '.' : '');
  const ok = m => String(m || '').replace(/[()]/g, '').replace(/([,;:.])\1+/g, '$1');
  const at = Object.entries(marks.b || {}).map(([o, m]) => [+o, 0, ok(m)]).concat(Object.entries(marks.a || {}).map(([o, m]) => [+o, 1, ok(m)])).filter(x => x[2]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let from = -Infinity;
  const out = groups.map((g, i) => {
    const last = g.words.length ? Math.max(...g.words.map(w => w.ord)) : from, to = i === groups.length - 1 ? Infinity : last;
    const mine = at.filter(x => x[0] > from && x[0] <= to); from = Math.max(from, last);
    // a mark on a middle member of a joined word: its quotation marks are kept, its comma is not
    const b = mine.filter(x => x[1] === 0).map(x => x[2]).join('');
    const a = mine.filter(x => x[1] === 1).map(x => (x[0] >= last ? x[2] : x[2].replace(/[^”’]/g, ''))).join('');
    return `${b}${g.form} (${g.gloss})${a}`;
  });
  return out.join(' ');
};
/** The gate's view of a verse text: the heads of its pairs in order, and the letters standing outside every pair. */
export function pairHeads(text) {
  const t = String(text || ''); const heads = []; let rest = ''; let i = 0;
  const RE = /([A-Za-z][A-Za-z'’-]*)\s+\(/g; let m;
  while ((m = RE.exec(t))) {
    if (m.index < i) continue;
    rest += t.slice(i, m.index);
    let d = 1, j = RE.lastIndex; for (; j < t.length && d; j++) { if (t[j] === '(') d++; else if (t[j] === ')') d--; }
    heads.push(m[1]); i = j; RE.lastIndex = j;
  }
  rest += t.slice(i);
  return { heads, outside: rest.replace(/[\s.,;:!?…“”"‘’'—–\-]/g, '') };
}

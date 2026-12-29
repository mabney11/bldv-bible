// merge-modforms.mjs — modification forms for the text apply-web-strongs does NOT render:
// the NT/Apocrypha reading text and fieldy's own saved verses (fieldy, 2026-10-01).
//
// apply-web-strongs.mjs renders the OT's machine text with modification forms segment by
// segment (BaYawam (in that day), NaAkal (we will eat)). Two other texts carry "word (gloss)"
// pairs too and get the same upgrade here, by modform-lib's mergeModforms(): a pair whose
// word is one of the verse's Hebrew roots becomes the full Hebrew word, and its gloss takes
// in the English its modifications account for ("We will akal (eat) our own lacham (bread)"
// -> "NaAkal (We will eat) Lachamanaw (our own bread)"). Names are left alone. Genesis 1-2
// are never touched (fieldy: those two chapters ease readers in).
//
//   --corpus   corpus.db ENG, canon > 39 (NT + Apocrypha), against the HEB edition's words.
//              Run after render-corpus --from-src --apply (render-all does), before reseed.
//   --saved    translation.db rows fieldy SAVED (status != 'none' or rich_text != '').
//              His choice when asked: "lets try to merge them, i may have translated in the
//              way we are shooting for and if not there will only be small variations".
//              His wording is kept; only "word (gloss)" pairs are upgraded. Every changed
//              row gets a translation_history row first (reversible), rich_text is merged
//              the same way, and translation_links english_indices are re-mapped onto the
//              new word positions.
//              2026-10-03 (fieldy, Isaiah 4:1: "I want readable glosses unless it is purely
//              contextual … this verse isnt keeping the order of the hebrew"): (1) a [label]
//              written before the woven glosses is woven in ("take [and]" -> "and take");
//              (2) a spelling reading-form-rules.json retired is respelled (Abayanaw ->
//              Abanaw); (3) a row he saved WITHOUT rewriting it — status 'none', plain text,
//              no links of his, its English still the machine's (>= 90% the same words) — is
//              handed back to the machine text: corpus.db's rendering, Hebrew word order,
//              rich_text cleared so every later render reaches it. --keep-saved-order skips (3).
//   --dry      report only.
//
// USAGE (from server/):
//   node merge-modforms.mjs [corpus.db] [translation.db] [surface-index.db] --corpus|--saved [--dry]
//   prod: node merge-modforms.mjs /data/corpus.db /data/translation.db /data/surface-index.db --saved
import PROV from './translation-provenance.cjs';
import VS from './eng-versification.cjs';   // translation.db = the site's (English) verse numbers; corpus.db ENG + tokens = Masoretic
import Database from 'better-sqlite3';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as MF from './modform-lib.mjs';
import * as LOL from './lex-owner-lib.mjs';
import { createRequire } from 'node:module';
import { loadRules as loadNameRules, divineGlosses, nameGlosses } from './name-form-lib.mjs';
const { wordGloss } = createRequire(import.meta.url)('./word-gloss.cjs');   // THE gloss of a word: the word chips read it from the same function

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const pos = argv.filter(a => !a.startsWith('--'));
const CORPUS = argv.includes('--corpus'), SAVED = argv.includes('--saved'), DRY = argv.includes('--dry');
const JSONL = argv.includes('--jsonl') ? [] : null;   // test aid: the changed corpus rows, for running the gates on a scratch db
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d; };
// a capitalised word mid-sentence that looks like a transliteration (a name the render left bare)
const NAMEISH = /^[A-Z][a-z]*(?:a[a-z]){2,}/;
const die = m => { console.error('✗ ' + m); process.exit(1); };
if (CORPUS === SAVED) die('pass exactly one of --corpus / --saved');
const CORPUS_DB = pos[0] || path.join(__dirname, 'corpus.db');
const TRANS_DB = pos[1] || path.join(__dirname, 'translation.db');
const INDEX_DB = pos[2] || path.join(__dirname, 'surface-index.db');
for (const f of [CORPUS_DB, INDEX_DB, ...(SAVED ? [TRANS_DB] : [])]) if (!existsSync(f)) die(`${f} not found`);

await MF.loadCharMap();
const sdb = new Database(INDEX_DB, { readonly: true });
const wordsOf = MF.verseWordsLoader(sdb);
const cdb = new Database(CORPUS_DB, { readonly: !CORPUS || DRY });

// The Hebrew words of a verse keyed the way the text is keyed (canon | text chapter | verse).
const ordOf = new Map();
for (const r of cdb.prepare(`SELECT canon_id c, chapter ch, verse v, ord_c, ord_v FROM verses WHERE corpus='ENG' AND canon_id IS NOT NULL AND ord_c IS NOT NULL`).iterate())
  ordOf.set(`${r.c}|${+r.ch}|${+r.v}`, [r.ord_c, r.ord_v]);
const hebWords = (c, ch, v) => {
  const o = ordOf.get(`${c}|${+ch}|${+v}`) || [+ch, +v];
  return wordsOf(c <= 39 ? 'BHS' : 'HEB', c, o[0], o[1]);
};

// Old whitespace-token positions -> new ones (translation_links english_indices). Words
// that survive are matched by LCS on their letters; a head word that became its full form
// ("akal" -> "NaAkal") maps to the unmatched new token in the same gap.
// Words that MOVED (Hebrew order): each old word -> the same word wherever it now stands (nearest
// relative position among equals), else the full form holding it ("malaak" in "HaMalaak"), else nearest.
export function reorderMap(oldText, newText) {
  const a = oldText.split(/\s+/).filter(Boolean), b = newText.split(/\s+/).filter(Boolean);
  const k = t => t.toLowerCase().replace(/[^a-z0-9]/g, '');
  const ka = a.map(k), kb = b.map(k), n = a.length, m = b.length, used = new Set();
  const rel = (i, j) => Math.abs(j / Math.max(1, m) - i / Math.max(1, n));
  const best = (i, ok) => { let pick = -1; for (let j = 0; j < m; j++) if (!used.has(j) && ok(j) && (pick < 0 || rel(i, j) < rel(i, pick))) pick = j; return pick; };
  const map = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (ka[i]) { const j = best(i, j => kb[j] === ka[i]); if (j >= 0) { map[i] = j; used.add(j); } }
  for (let i = 0; i < n; i++) if (map[i] < 0 && ka[i].length >= 2) { const j = best(i, j => kb[j].includes(ka[i]) && /[A-Z]/.test(b[j])); if (j >= 0) { map[i] = j; used.add(j); } }
  for (let i = 0; i < n; i++) if (map[i] < 0) { const j = best(i, () => true); map[i] = j >= 0 ? j : Math.max(0, Math.min(m - 1, Math.round(i * m / Math.max(1, n)))); if (j >= 0) used.add(j); }
  return map;
}
export function indexMap(oldText, newText) {
  const a = oldText.split(/\s+/).filter(Boolean), b = newText.split(/\s+/).filter(Boolean);
  const k = t => t.toLowerCase().replace(/[^a-z0-9]/g, '');
  const ka = a.map(k), kb = b.map(k), n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = (ka[i] && ka[i] === kb[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const map = new Array(n).fill(-1), usedB = new Set();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (ka[i] && ka[i] === kb[j]) { map[i] = j; usedB.add(j); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  for (let i = 0; i < n; i++) {
    if (map[i] >= 0) continue;
    let p = i - 1; while (p >= 0 && map[p] < 0) p--;
    let q = i + 1; while (q < n && map[q] < 0) q++;
    const lo = p >= 0 ? map[p] : -1, hi = q < n ? map[q] : m;
    let pick = -1;
    // the head word lives on inside its full form ("malaak" in "HaMalaak"), which may sit
    // before the English words the form took in
    if (ka[i].length >= 2) for (let j = Math.max(0, lo - 5); j < Math.min(m, hi + 5); j++)
      if (!usedB.has(j) && kb[j].includes(ka[i]) && /[A-Z]/.test(b[j])) { pick = j; break; }
    if (pick < 0) for (let j = lo + 1; j < hi; j++) if (!usedB.has(j)) { pick = j; break; }
    if (pick >= 0) usedB.add(pick);
    map[i] = pick >= 0 ? pick : Math.max(0, Math.min(m - 1, lo >= 0 ? lo : 0));
  }
  return map;
}

let seen = 0, changed = 0, pairs = 0, linkRows = 0;
let joinedWords = 0, joinedVerses = 0, joinSkippedNames = 0;
let namesGlossed = 0;   // nameGlosses: names given their English (2026-10-30)   // joinFolded: the display's joined words (2026-10-30)
const samples = [];
if (CORPUS) {
  // ── THE ALIGNER'S WORDS (NT) ─────────────────────────────────────────────────────────
  // fieldy, 2026-10-01: "I want the new testament and apocrypha to also adhere to the hebrew
  // focused translation." The OT reads Hebrew word by Hebrew word because the WEB tags its
  // English with Strong's. The NT English has no tags; build-align-links.mjs learns
  // English<->Strong's from the OT and writes, per NT verse, which English words answer
  // which HEB-edition token (translation_links lang='HEB-auto', english_indices into the
  // verse's text_src words). Every such span still plain English in the rendered text
  // becomes that Hebrew word — "Form (english)" — exactly as an OT segment does.
  const stripGlosses = t => String(t || '').replace(/\b[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'-]*\s+\(([^()]*)\)/g, '$1');
  const alignWords = t => stripGlosses(t).toLowerCase().replace(/[^a-zÀ-ɏ'\s-]/g, ' ').split(/\s+/).filter(Boolean);
  const nw = t => t.toLowerCase().replace(/[^a-zÀ-ɏ'\s-]/g, ' ').split(/\s+/).filter(Boolean);
  const UNIT = /[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’-]*\s+\((?:[^()]|\([^()]*\))*\)|[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’-]*/g;
  const PAIR_UNIT = /^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’-]*\s+\(/;
  const links = new Map();   // "canon|ord_c|ord_v" -> [{ ix:[...], ord }]
  if (existsSync(TRANS_DB)) {
    try {
      const ldb = new Database(TRANS_DB, { readonly: true });
      for (const l of ldb.prepare(`SELECT book_id b, chapter c, verse v, english_indices ei, token_ordinals tk FROM translation_links WHERE lang='HEB-auto'`).iterate()) {
        let ix, tk; try { ix = JSON.parse(l.ei || '[]'); tk = JSON.parse(l.tk || '[]'); } catch { continue; }
        if (!ix.length || tk.length !== 1) continue;
        const k = `${l.b}|${l.c}|${l.v}`; if (!links.has(k)) links.set(k, []);
        links.get(k).push({ ix, ord: tk[0] });
      }
      ldb.close();
    } catch (e) { console.warn(`  ⚠ aligner links unreadable (${e.message}) — NT gets only its glossed words`); }
  }
  if (!links.size) console.warn('  ⚠ no HEB-auto links in translation.db — run build-align-links.mjs --apply first; NT gets only its glossed words');
  const lcsMap = (a, b) => {   // a[i] -> index in b, or -1
    const n = a.length, m = b.length, dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const out = new Array(n).fill(-1);
    for (let i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { out[i] = j; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
    return out;
  };
  let filled = 0;
  const fill = (text, src, verseLinks, ws) => {
    if (!verseLinks || !verseLinks.length || !src) return text;
    const units = [...text.matchAll(UNIT)].map(m => ({ s: m.index, e: m.index + m[0].length, t: m[0], pair: PAIR_UNIT.test(m[0]) }));
    const rw = [], ru = [];
    units.forEach((u, k) => { for (const w of nw(u.pair ? u.t.replace(/^[^(]*\(/, '').replace(/\)$/, '') : u.t)) { rw.push(w); ru.push(k); } });
    const sMap = lcsMap(alignWords(src), rw);
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    const present = new Set(units.filter(u => u.pair).map(u => norm(u.t.replace(/\s*\(.*$/s, ''))));
    const reps = [], taken = new Set();
    for (const l of verseLinks) {
      const word = ws.find(x => x.ord === l.ord);
      if (!word || word.isName || present.has(word.rootTr) || present.has(norm(word.form))) continue;
      const us = l.ix.map(i => (sMap[i] >= 0 ? ru[sMap[i]] : -1));
      if (us.some(u => u < 0)) continue;
      const lo = Math.min(...us), hi = Math.max(...us);
      let ok = true;
      for (let k = lo; k <= hi; k++) if (units[k].pair || taken.has(k) || (k > lo && !/^\s+$/.test(text.slice(units[k - 1].e, units[k].s)))) ok = false;
      if (!ok) continue;
      for (let k = lo; k <= hi; k++) taken.add(k);
      reps.push({ s: units[lo].s, e: units[hi].e, ord: word.ord, tr: word.form, eng: text.slice(units[lo].s, units[hi].e) });
    }
    if (!reps.length) return text;
    let out = text;
    for (const r of reps.sort((a, b) => b.s - a.s)) out = out.slice(0, r.s) + `${r.ord}${r.tr} (${r.eng})` + out.slice(r.e);
    filled += reps.length;
    return out;
  };
  // ── EVERY HEBREW WORD ITS ENGLISH (NT + Apocrypha) ──────────────────────────────────
  // After the render's glosses and the Parallel links, most of a verse's Hebrew words still
  // had no English of their own (NT: 40% represented). The table build-align-links learns
  // from the WEB's tagged OT — p(english word | Strong's) — pairs each remaining Hebrew word
  // with the plain English words it best explains, near its own place in the verse. Floors:
  // the word must be at least MF_RATIO times likelier under this Strong's than anywhere
  // (NULL), with p >= MF_P, within MF_DIST of the Hebrew word's relative position. A Hebrew
  // word takes ONE contiguous run of English; the run becomes "Form (english)", and
  // mergeModforms() then lets its prefixes take in "in the", "and", "we will" as in the OT.
  // RETIRED 2026-10-14 — fieldy: "I never agreed for that stuff to be a source of truth
  // affecting my corpus. What I put in my lexicons/homographs are to be the source of truth."
  // align-table.json is no longer read: no English is assigned to a Hebrew word by the learned
  // table (alignFill is a no-op), and a word with no English of its own gets HIS chip gloss
  // (lexicon/homographs) or his placeholder (the root's paleo) — never the table's likeliest word.
  const TAB = null;
  const MF_P = +val('--min-p', '0.03'), MF_RATIO = +val('--min-ratio', '2'), MF_DIST = +val('--max-dist', '0.3');
  let aligned = 0;
  const FUNC = new Set(('a an the and or but if for nor so yet of to in into on onto at by with from as than that this these those which who whom whose what ' +
    'i me my we us our you your he him his she her it its they them their be is are was were been being have has had do does did will shall would should ' +
    'may might must can could not no up out there then when where while all any some').split(' '));
  const _tops = new Map();
  const topOf = sn => { if (!_tops.has(sn)) _tops.set(sn, Object.entries(TAB.sn[sn] || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0])); return _tops.get(sn); };
  const alignFill = (text, ws) => {
    if (!TAB) return text;
    const units = [...text.matchAll(UNIT)].map(m => ({ s: m.index, e: m.index + m[0].length, t: m[0], pair: PAIR_UNIT.test(m[0]) }));
    if (!units.length) return text;
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    // Hebrew words already in the text — as a pair's word, or a bare name/divine word
    const usedW = new Set();
    for (const u of units) {
      const w = norm(u.pair ? u.t.replace(/\s*\(.*$/s, '') : u.t);
      const x = ws.find(h => !usedW.has(h) && (norm(h.form) === w || h.rootTr === w || h.snTr === w));
      if (x) usedW.add(x);
    }
    const maxOrd = Math.max(...ws.map(h => h.ord));
    const H = ws.filter(h => !usedW.has(h) && !h.isName && TAB.sn[h.sn]);
    if (!H.length) return text;
    const cand = [];
    units.forEach((u, k) => {
      if (u.pair || !/^[a-z]/i.test(u.t)) return;
      const w = u.t.toLowerCase().replace(/[’'].*$/, '');
      if (!w || (/^[A-Z]/.test(u.t) && k > 0 && !/[.!?:;“"‘]\s*$/.test(text.slice(units[k - 1].e, u.s)) && NAMEISH.test(u.t))) return;
      const nullP = Math.max(TAB._null[w] || 0, 1e-5);
      const re = (k + 0.5) / units.length;
      for (const h of H) {
        const p = TAB.sn[h.sn][w] || 0;
        if (p < MF_P) continue;
        // a function word ("for", "him", "have") only for a Hebrew word whose OWN English it
        // is: among its three likeliest, at p >= 0.2 — "Kay (for)" yes, "Kay (have)" never
        if (FUNC.has(w) && (p < 0.2 || !topOf(h.sn).includes(w))) continue;
        const ratio = p / nullP;
        if (ratio < MF_RATIO) continue;
        const d = Math.abs(re - (h.ord - 0.5) / maxOrd);
        if (d > MF_DIST) continue;
        cand.push({ k, h, sc: Math.log(ratio) - 4 * d });
      }
    });
    // a preposition carrying its pronoun is its own word: "to him", "for you"
    for (const h of H.concat(ws.filter(x => !usedW.has(x) && /prep/.test(x.pos || '') && !TAB.sn[x.sn]))) {
      const pm = h.mods.find(m => m.pron); if (!pm || !/prep/.test(h.pos || '')) continue;
      const head = h.comps.find(c => c.css === 'mod-prep');
      const preps = new Set([...(head && MF.PREP_EN()[head.paleo] || []), ...Object.keys((TAB.sn[h.sn]) || {}).slice(0, 4)]);
      const prons = new Set([...(MF.PRS_EN()[pm.pr] || [])]);
      for (let k = 0; k + 1 < units.length; k++) {
        const a = units[k], b = units[k + 1];
        if (a.pair || b.pair || !/^\s+$/.test(text.slice(a.e, b.s))) continue;
        if (preps.has(a.t.toLowerCase()) && prons.has(b.t.toLowerCase())) { cand.push({ k, h, sc: 50 }, { k: k + 1, h, sc: 50 }); break; }
      }
    }
    cand.sort((a, b) => b.sc - a.sc);
    const owner = new Map(), best = new Map();   // unit -> h ; h -> best unit
    for (const c of cand) {
      if (owner.has(c.k)) continue;
      owner.set(c.k, c.h);
      if (!best.has(c.h)) best.set(c.h, c.k);
    }
    const reps = [];
    for (const [h, k0] of best) {
      let lo = k0, hi = k0;
      const adj = (a, b) => /^\s+$/.test(text.slice(units[a].e, units[b].s));
      while (lo > 0 && owner.get(lo - 1) === h && adj(lo - 1, lo)) lo--;
      while (hi + 1 < units.length && owner.get(hi + 1) === h && adj(hi, hi + 1)) hi++;
      reps.push({ s: units[lo].s, e: units[hi].e, ord: h.ord, tr: h.form });   // the full form even if nothing else touches it
    }
    let out = text;
    for (const r of reps.sort((a, b) => b.s - a.s)) out = out.slice(0, r.s) + `${r.ord}${r.tr} (${out.slice(r.s, r.e)})` + out.slice(r.e);
    aligned += reps.length;
    return out;
  };
  // a Hebrew word with no English of its own: its lexicon gloss (fieldy's curated words),
  // else the table's likeliest English for its Strong's — modifications woven in
  let LEX = {};
  try { LEX = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'lexicon.json'), 'utf8')); } catch { LEX = {}; }
  const ROOTS = (() => { try { return JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'strongs-roots.json'), 'utf8')); } catch { return {}; } })();
  const tidy = g => String(g || '').replace(/\[[^\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\/]+|[\s\/]+$/g, '').trim();
  const PREPWORDS = new Set([...Object.values(MF.PREP_EN()).flatMap(x => [...x]), ...'upon over on with before after under against about between among toward unto beside behind above below through beyond within'.split(' ')]);
  const LO = LOL.shared();   // which Strong's a spelling-keyed lexicon gloss belongs to
  const glossOf = h => {
    // the chip's own gloss (fieldy's curated lexicon/homographs, as the Parallel shows it),
    // else his placeholder: the root's paleo (the learned table no longer answers, 2026-10-14)
    const root = h.comps.find(c => c.css === 'root' || c.css === 'mod-nmpr') || h.comps.find(c => c.true_root) || h.comps.find(c => c.css === 'mod-prep') || h.comps[h.comps.length - 1];
    // a chip baked with ANOTHER Strong's lexicon gloss (shared spelling: H1836 "this" baked as
    // "Dan") is not this word's gloss — lex-owner-lib decides, the WEB table answers instead
    const chipOk = c => !(c && c.gloss_src === 'lexicon' && !LO.fits(c.true_root || c.paleo, LEX[c.true_root || c.paleo] || c.translation, c.sn || h.sn));
    let g = homoOf(h) || (!h.mods.length && curatedOf(h)) || (root && chipOk(root) ? tidy(root.translation) : '');
    // a preposition's chip may carry a homograph's sense (עָלֵינוּ "went up"): its WEB English first
    if (/prep/.test(h.pos || '') && h.sn !== 'H853' && TAB && TAB.sn[h.sn]) {
      const p = Object.entries(TAB.sn[h.sn]).sort((a, b) => b[1] - a[1]).map(x => x[0]).find(w => PREPWORDS.has(w));
      if (p) g = p;
    }
    if (/^[\u{10900}-\u{1091F}\s\/]*$/u.test(g) || /^\[.*\]$/.test(g)) g = '';
    if (!g && TAB && TAB.sn[h.sn]) g = Object.entries(TAB.sn[h.sn]).sort((a, b) => b[1] - a[1])[0][0];
    if (!g && root) g = root.paleo;
    return g ? MF.weave(h, g) : '';
  };
  // NT concepts the OT already names (lexicon/reading-concepts.json): repent -> Nacham …
  const CONC = MF.loadConcepts();
  const PAIR_RE = /(\d+)?\b([A-Za-z][A-Za-z'’-]*)\s+\(((?:[^()]|\([^()]*\))*)\)/g;
  let conceptN = 0;
  const applyConcepts = (text, ws) => {
    if (!CONC.length) return { text, ws };
    let out = text, W = ws.slice();
    for (const C of CONC) {
      for (let guard = 0; guard < 30; guard++) {
        // the next English word of this family not yet inside a concept pair
        const pairs = [...out.matchAll(PAIR_RE)];
        const inPair = idx => pairs.find(pm => idx > pm.index + pm[0].indexOf('(') && idx < pm.index + pm[0].length);
        let hit = null;
        for (const tm of out.matchAll(/[A-Za-z]+/g)) {
          if (!C.re.test(tm[0])) continue;
          const pm = inPair(tm.index);
          if (pm && pm[1] && W.some(x => x.concept === C.name && String(x.ord) === pm[1].slice(1, -1))) continue;   // already done
          hit = { tm, pm }; break;
        }
        if (!hit) break;
        const h = W.find(x => !x.concept && C.matches(x));
        if (!h) break;                                   // the verse's Hebrew has no word for it: English stays
        const cw = MF.conceptWord(h, C);
        W = W.map(x => (x === h ? cw : x));
        const mk = `\uE002${cw.ord}\uE003`;
        if (hit.pm) {
          const pm = hit.pm, head = pm.index + (pm[1] ? pm[1].length : 0);
          out = out.slice(0, pm.index) + mk + cw.form + out.slice(head + pm[2].length);
        } else {
          out = out.slice(0, hit.tm.index) + `${mk}${cw.form} (${hit.tm[0]})` + out.slice(hit.tm.index + hit.tm[0].length);
        }
        conceptN++;
      }
    }
    return { text: out, ws: W };
  };
  const ilWhy = new Map(); let ilOk = 0;
  const NR = loadNameRules();
  // curated gloss for an unmodified word (MF.curatePairs): its own lexicon entry — unless that
  // spelling is the root of ANOTHER, common, Strong's (𐤄𐤌𐤄 is H1993 "great uproar"; the
  // verse's 𐤄𐤌𐤄 is H1992 "they"), a name's spelling never blocks (𐤀𐤔𐤓𐤉 Asharay "He who"
  // vs the gentilic H843) — else the chip's curated gloss
  const ROOT_OWNERS = new Map();
  for (const [sn, p] of Object.entries(ROOTS)) { if (!ROOT_OWNERS.has(p)) ROOT_OWNERS.set(p, new Set()); ROOT_OWNERS.get(p).add(sn); }
  // fieldy's homographs, read from HIS FILE on every run — not only through the chip baked into
  // surface-index.db, which predates any entry he adds after the last index build (2026-10-14:
  // "𐤀𐤌_H518": "although - rhetorical" was live on the site but the reading text still said
  // "Am (mother)"). Same order as server.js reGlossOne: <paleo>_H###, then <paleo>_<pos>.
  let HOMO = {};
  try { HOMO = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'homographs.json'), 'utf8')); } catch { HOMO = {}; }
  // hebrew-extra-lexicon.json: blank keys are his worklist (register-lexicon-placeholders.mjs); a value he typed there
  // glosses the root exactly as lexicon.json does (server.js gsIsGlossed / the bake read it too)
  let XLEX = {}; try { XLEX = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'hebrew-extra-lexicon.json'), 'utf8')); } catch { XLEX = {}; }
  // the lookup itself is modform-lib's (one copy): keyed by the word's HEAD, so a prefix never hides it (2026-12-24, "WaAm")
  const homoOf = MF.makeHomographs(HOMO, ROOTS);
  const curatedOf = h => {
    const root = h.comps.find(c => c.css === 'root') || h.comps.find(c => c.true_root) || null;   // a particle's head is mod-intj / mod-prps
    const chip = root ? tidy(root.translation) : '';
    const placeholder = g => !g || /^[\u{10900}-\u{1091F}\s\/]*$/u.test(g);
    // 0. his homograph for this Strong's / part of speech, straight from homographs.json
    { const g = homoOf(h); if (g) return g; }
    // 1. his Strong's-specific (homograph) gloss: Irawam "cunning / crafty", not 𐤏𐤓𐤅𐤌 "naked"
    if (root && root.gloss_src === 'homograph' && !placeholder(chip)) return chip;
    // 2. the word's own spelling in his lexicon (𐤀𐤔𐤓𐤉 "He who") — unless that spelling is
    //    another common word's root (𐤄𐤌𐤄 = H1993 "great uproar", but here H1992 "they")
    const surf = h.comps.map(c => c.paleo).join('');
    const own = ROOT_OWNERS.get(surf);
    //    …and when the spelling is SHARED by several Strong's (𐤀𐤌 = H517 "mother" and H518
    //    "if/although"), only the owner(s) the gloss belongs to may take it (lex-owner-lib:
    //    Strong's definition + WEB-learned English). Habakkuk 2:3 "Am (mother)" — fieldy:
    //    "despite my tokens disagreeing" / "i need a general solution, not a hotfix"
    if (tidy(LEX[surf]) && own && own.has(h.sn) && !LO.fits(surf, LEX[surf], h.sn)) { /* another owner's word: fall through */ }
    else if (tidy(LEX[surf]) && !(own && !own.has(h.sn) && !MF.isNameTr(MF.formOf([{ paleo: surf, css: 'root' }])))) return tidy(LEX[surf]);
    // 3. the root's lexicon gloss — only when no other Strong's shares that root (𐤀𐤐 is
    //    "also" H637 and "nose" H639: the English of the verse is kept instead)
    const rp = root && (root.true_root || root.paleo);
    const owners = rp ? ROOT_OWNERS.get(rp) : null;
    if (root && root.gloss_src === 'lexicon' && !placeholder(chip) && (!owners || (owners.size === 1 && owners.has(h.sn)))) return chip;
    return '';
  };

  const ORIG = MF.loadOrigEnglish(cdb, __dirname);   // the WEB / text_src: which parentheses are the WEB's own (unnest)
  // the head of a word in the mechanical baseline: a name's English (Yawasap -> Joseph; empty = the gold "()"),
  // else his homograph / the chip's lexicon gloss with the transliteration part dropped ("Shabath / Rest" -> "Rest"),
  // else the root's paleo — his placeholder to fill
  const MECH = !argv.includes('--no-mechanical');
  let mechN = 0, mechNone = 0;
  const lettersOf = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  const dropTranslit = (g, w, head) => {
    const own = new Set([w.rootTr, w.snTr, MF.formOf([{ ...head, css: 'root' }]).toLowerCase(), lettersOf(w.form)].map(lettersOf).filter(Boolean));
    return String(g || '').split('/').map(x => x.trim()).filter(x => x && !own.has(lettersOf(x))).join(' / ');
  };
  const isPaleo = g => /^[\u{10900}-\u{1091F}\s\/]*$/u.test(g || '');
  let mechEng = '';   // the verse's original English: which English a name with several takes (Yawasap -> Joseph)
  const mechHead = (w, head) => {
    const hf = MF.formOf([{ ...head, css: 'root' }]);
    // the name as the text spells it: a compound written as several words ("Day-Zahab"), a compound hyphenated
    // ("Yasharaal" -> "Yashar-Al") — the key his name lists use
    const nf = w.compoundForm || MF.hyphenatedForm(hf);
    // his name-form rules first: Alahayam (God), Yashawai (Jesus), Yahawah (Yahawah) …, then a name's English as its verse says it
    if (NR.glossed && (NR.glossed.has(nf) || NR.glossed.has(hf))) return NR.glossed.get(nf) || NR.glossed.get(hf);
    if (w.isName || head.css === 'mod-nmpr' || w.compoundForm) {
      // its English names, never its own spelling (name-glosses.json lists "Yasharaal" for Yashar-Al: John 1:49 read "Yashar-Al (Yashar-Al)")
      const cands = ((NR.nameCands && (NR.nameCands.get(nf) || NR.nameCands.get(hf))) || []).filter(c => ![nf, hf, w.form].some(x => lettersOf(x) === lettersOf(c)));
      const pick = cands.find(c => new RegExp(`(^|[^A-Za-z])${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`).test(mechEng)) || cands[0];
      const en = pick || (NR.selfGlossEn && NR.selfGlossEn.get(nf)) || MF.nameEnglish(w.rootTr) || '';
      // NOTHING STANDS UNGLOSSED (fieldy 2026-12-11: "lets gloss every name including Yashar-Al (Israel)" / "nothing
      // should not be glossed, in fact lets also gloss Yahawah (Yahawah)"): a name with no English is glossed with
      // itself — "Mahayatab-Al (Mahayatab-Al)", "MaGath (from Gath)" — never the empty gold "()"
      return en || nf;
    }
    // HIS LEXICON AS IT STANDS NOW, before the chip baked into surface-index.db (fieldy 2026-11-22, Gen 29:35
    // "AYawadah ([I] 𐤉𐤃𐤄)" after he set 𐤉𐤃𐤄 "Confess"): the chip holds whatever the lexicon said at the last
    // build-surface-index — a placeholder or an older gloss — and used to win, so a lexicon edit never reached the
    // reading text until a full rebuild. Order: his homograph (root_SN / root_pos, then the bare SN key), his lexicon,
    // his hebrew-extra entry, then the chip (only when it is a real gloss), else the root's paleo = his placeholder.
    const rk = head.true_root || head.paleo;
    const real = g => { const t = tidy(g); return t && !isPaleo(t) && !/^\[.*\]$/.test(t) ? t : ''; };
    // One rule for the chip and the sentence (word-gloss.cjs, 2026-12-27: "Ilayak (my _ over yours [you])" stood over a chip
    // that read "over [you]"). The chip's baked gloss only answers for a particle he has no entry for.
    const src = real(wordGloss({ homographs: HOMO, lexicon: LEX, hebExtra: XLEX, roots: ROOTS },
      { sn: w.sn, pos: w.pos, morph: w.morph, paleo: head.paleo, trueRoot: head.true_root, translits: [hf, w.snTr, w.rootTr] }).text)
      || (/^mod-(prep|conj|art|nega|inrg)/.test(head.css || '') ? real(head.translation) : '');
    if (!src) return rk || '';   // his placeholder
    return dropTranslit(src, w, head) || tidy(src);   // a gloss that was only the transliteration keeps it — never an empty slot (2026-12-11)
  };
  // ONE PASS FROM CLEAN TEXT (2026-10-30). The OT's text here is apply-web-strongs' output as loaded —
  // but this pass rewrote it in place, so every `--surface` run (which does not reload the OT) ran it
  // AGAIN over its own output: ~90 OT verses drifted each run and a name used twice grew a copy per run
  // (Gen 14:13 "LaAbaram (Abram)" x10). `text_base` keeps the OT text as loaded; every run starts from
  // it. A full render-all re-inserts the OT rows (text_base empty) and so takes the fresh text.
  // (NT/Apocrypha are already re-rendered from text_src by render-corpus before this step.)
  if (!DRY) { try { cdb.exec(`ALTER TABLE verses ADD COLUMN text_base TEXT`); } catch { /* exists */ } }
  const hasBase = cdb.prepare(`PRAGMA table_info(verses)`).all().some(c => c.name === 'text_base');
  const rows = cdb.prepare(`SELECT id, canon_id c, chapter ch, verse v, ord_c, ord_v, text, coalesce(text_src,'') src${hasBase ? ", coalesce(text_base,'') base" : ", '' base"} FROM verses WHERE corpus='ENG' AND canon_id IS NOT NULL AND text IS NOT NULL${MECH ? '' : " AND text != ''"}`).all();   // a verse the WEB leaves out (Luke 17:36) still has its Hebrew
  const upd = DRY ? null : cdb.prepare(`UPDATE verses SET text = ? WHERE id = ?`);
  const setBase = DRY || !hasBase ? null : cdb.prepare(`UPDATE verses SET text_base = ? WHERE id = ?`);
  let baseUsed = 0, baseSaved = 0, hebTooBig = 0; const hebTooBigBooks = new Map();
  cdb.transaction(() => {
    // test aids: --only c:ch:v,… limits the run; --text-json file {"c:ch:v": text} replaces the db text
    const ONLY = argv.includes('--only') ? new Set(val('--only', '').split(',')) : null;
    // refresh-lexicon-glosses.mjs: --only-heb FILE = a JSON array of Hebrew verse keys "canon|chapter|verse" (the tokens'
    // own numbering, = ord_c/ord_v) whose words a lexicon change touched; --mechanical-only = write ONLY verses the
    // mechanical baseline writes from their Hebrew words (deterministic from the words + lexicon, so it can run alone,
    // any time, without the rest of render-all — the other paths start from text render-corpus left)
    const ONLY_HEB = argv.includes('--only-heb') ? new Set(JSON.parse(readFileSync(val('--only-heb'), 'utf8'))) : null;
    const MECH_ONLY = argv.includes('--mechanical-only');
    const SHOW = argv.includes('--show');
    const TJ = argv.includes('--text-json') ? JSON.parse(readFileSync(val('--text-json'), 'utf8')) : null;
    for (const r of rows) {
      if (ONLY && !ONLY.has(`${r.c}:${r.ch}:${r.v}`)) continue;
      if (ONLY_HEB) { const o = ordOf.get(`${r.c}|${+r.ch}|${+r.v}`) || [+r.ch, +r.v]; if (!ONLY_HEB.has(`${r.c}|${o[0]}|${o[1]}`)) continue; }
      if (TJ && TJ[`${r.c}:${r.ch}:${r.v}`]) r.text = TJ[`${r.c}:${r.ch}:${r.v}`];
      const dbText = r.text;                       // what is stored now: unchanged output = no write
      if (r.c <= 39 && !TJ) {
        if (r.base) { r.text = r.base; baseUsed++; }
        else { if (setBase) setBase.run(r.text, r.id); baseSaved++; }
      }
      // the OT's own forms come from apply-web-strongs; this pass gives its NAMES their
      // prefixes and finishes any pair it left (Genesis 1-2 stay as they are)
      if (!MF.modformApplies(r.c, r.ch)) continue;
      seen++;
      let ws = hebWords(r.c, r.ch, r.v);
      // HEBREW THAT IS NOT THIS VERSE'S (2026-10-30, Jasher 10:11: the HEB edition's "10:11" is a whole
      // passage — Joseph's coat — beside one English sentence; the pass wrote every Hebrew word in order
      // and scattered the sentence through it). Far more Hebrew than English = another versification:
      // the verse keeps its English.
      if (r.c > 39 && ws.length) {
        const eng = ((r.src || r.text).match(/[A-Za-z’']+/g) || []).length;
        if (ws.length > Math.max(3 * eng, eng + 40)) { hebTooBig++; hebTooBigBooks.set(r.c, (hebTooBigBooks.get(r.c) || 0) + 1); ws = []; }
      }
      // THE MECHANICAL BASELINE (fieldy 2026-11-18): an untouched verse is its Hebrew words, in order, grouped as the
      // display draws them, each glossed only from its own chips — no WEB English (MF.mechanicalPairs).
      if (!r.text && !ws.length) continue;   // no English and no Hebrew: nothing to write
      if (MECH && ws.length) {
        mechEng = ORIG.get(`${r.c}|${+r.ch}|${+r.v}`) || r.src || '';
        const ho = ordOf.get(`${r.c}|${+r.ch}|${+r.v}`) || [+r.ch, +r.v];   // the tokens' own numbering, which the marks are keyed by
        let t = MF.mechanicalText(MF.mechanicalPairs(MF.withOwnEnglish(r.c, ho[0], ho[1], ws), mechHead), MF.punctFor(r.c, ho[0], ho[1]));
        t = divineGlosses(t, NR).fixed;
        { const ng = nameGlosses(t, NR, ORIG.get(`${r.c}|${+r.ch}|${+r.v}`) || ''); if (ng.hits.length) { t = ng.fixed; namesGlossed += ng.hits.length; } }
        t = MF.respellRetired(t);
        if (NR.unhyphenRe) t = t.replace(NR.unhyphenRe, (m, pre, name) => pre + (NR.unhyphenTo.get(name) || name));
        if (NR.hyphenRe) t = t.replace(NR.hyphenRe, (m, pre, name) => pre + (NR.hyphenTo.get(name) || name));
        mechN++;
        if (SHOW) console.log(`  ${r.c}:${r.ch}:${r.v}  ${t}`);   // test aid: --show prints every verse written
        if (t === dbText) continue;
        changed++; pairs += ws.length;
        if (samples.length < (ONLY ? 99 : 12) && (ONLY || (r.c <= 66 && (r.c > 39 || samples.length < 4)))) samples.push(`${r.c}:${r.ch}:${r.v}  ${t}`);
        if (upd) upd.run(t, r.id);
        if (JSONL) JSONL.push(JSON.stringify({ c: r.c, ch: r.ch, v: r.v, text: t }));
        continue;
      }
      if (MECH) mechNone++;
      if (MECH_ONLY) continue;   // not a mechanical verse: left to the full render
      if (!r.text) continue;
      const text0 = r.text;
      r.text = MF.respellRetired(MF.unlabel(r.text, ws).text);   // text an older run left in full form: no [label], no retired spelling
      r.text = divineGlosses(r.text, NR).fixed;   // Alahayam (God), Yashawai (Jesus), Mashayach (Christ / Anointed One) — before the forms, so prefixes join
      // every other NAME glossed with the English its verse uses: "Yawasap (Joseph)", never a bare "Yawasap ()" (2026-10-30)
      { const ng = nameGlosses(r.text, NR, ORIG.get(`${r.c}|${+r.ch}|${+r.v}`) || ''); if (ng.hits.length) { r.text = ng.fixed; namesGlossed += ng.hits.length; } }
      const cc = r.c > 39 ? applyConcepts(r.text, ws) : { text: r.text, ws }; ws = cc.ws;   // NT/Apocrypha words the OT already names
      const t1 = fill(cc.text, r.src, links.get(`${r.c}|${r.ord_c}|${r.ord_v}`), ws);
      // every pair whose word is in the verse's Hebrew becomes its full form, as in the OT
      let r2 = MF.mergeModforms(t1, ws, { all: true, keepMarks: true });
      { const t2 = alignFill(r2.text, ws); if (t2 !== r2.text) { const r3 = MF.mergeModforms(t2, ws, { all: true, keepMarks: true }); r2 = { text: r3.text, n: r2.n + r3.n }; } }
      r2.text = MF.curatePairs(r2.text, ws, curatedOf);
      // Hebrew word order, every Hebrew word, the English inside its brackets
      // baseline: each gloss is its word's own English + its chips; leftover helpers dropped (fieldy, 2026-10-22)
      const il = MF.interlinear(r2.text, ws, glossOf, { baseline: true });
      const grp = r.c <= 39 ? 'OT' : r.c <= 66 ? 'NT' : 'Apoc';
      if (il.ok) { r2 = { text: il.text, n: r2.n }; ilOk++; ilWhy.set(grp + ' hebrew-order', (ilWhy.get(grp + ' hebrew-order') || 0) + 1); } else ilWhy.set(grp + ' ' + il.why, (ilWhy.get(grp + ' ' + il.why) || 0) + 1);
      r2.text = r2.text.replace(/\uE002\d+r?\uE003/g, '');
      r2.text = MF.respellRetired(r2.text);
      // no gloss inside a gloss: the WEB's own brackets go, a word inside a gloss shows its English (fieldy, 2026-10-22)
      r2.text = MF.unnest(r2.text, ORIG.get(`${r.c}|${+r.ch}|${+r.v}`) || '');
      // the display's joined words written as one pair: "Mawal (before) HaAlahayam (the God)" -> "MawalaHaAlahayam (before the God)"
      { const j = MF.joinFolded(r2.text, ws); if (j.joined) { r2.text = j.text; joinedWords += j.joined; joinedVerses++; } joinSkippedNames += j.skippedNames; }
      if (r2.text === dbText) continue;
      changed++; pairs += r2.n;
      if (samples.length < (ONLY ? 99 : 12) && (ONLY || (r.c <= 66 && (r.c > 39 || samples.length < 4)))) samples.push(`${r.c}:${r.ch}:${r.v}  ${r2.text}`);
      if (upd) upd.run(r2.text, r.id);
      if (JSONL) JSONL.push(JSON.stringify({ c: r.c, ch: r.ch, v: r.v, text: r2.text }));
    }
  })();
  if (JSONL) writeFileSync(argv[argv.indexOf('--jsonl') + 1], JSONL.join('\n') + '\n');
  if (MECH) console.log(`  MECHANICAL BASELINE: ${mechN.toLocaleString()} verses written as their Hebrew words with chip glosses; ${mechNone.toLocaleString()} with no Hebrew words kept their English`);
  console.log(`  OT clean base (text_base): ${baseUsed.toLocaleString()} verses started from it, ${baseSaved.toLocaleString()} saved now` + (hasBase ? '' : ' — column missing (dry run on an old db)'));
  console.log(`  Hebrew of another versification (far longer than the verse's English) left out: ${hebTooBig.toLocaleString()} verses` + (hebTooBig ? ' (' + [...hebTooBigBooks].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}: ${n}`).join(', ') + ')' : ''));
  console.log(`  joined words (the display's): ${joinedWords.toLocaleString()} pairs written as one in ${joinedVerses.toLocaleString()} verses; ${joinSkippedNames.toLocaleString()} left apart (a name after the particle — the name gates do not know it yet)`);
  console.log(`  names glossed with their verse's English ("Yawasap (Joseph)"): ${namesGlossed.toLocaleString()}`);
  joinedWords = joinedVerses = joinSkippedNames = 0; namesGlossed = 0;
  console.log(`modification forms (corpus.db ENG, Gen 3 on: OT names + NT + Apocrypha): ${changed.toLocaleString()} of ${seen.toLocaleString()} verses, ${pairs.toLocaleString()} Hebrew words written ` +
              `(${filled.toLocaleString()} from the Parallel links; learned table retired)${DRY ? ' (dry run)' : ''}`);
  console.log(`  Hebrew word order: ${ilOk.toLocaleString()} verses; English order kept: ${[...ilWhy].map(([k, n]) => `${n.toLocaleString()} ${k}`).join(', ') || 'none'}; concept words (repent/baptize/genealogy…): ${conceptN}`);
} else {
  const tdb = new Database(TRANS_DB, { readonly: DRY });
  const rows = tdb.prepare(`SELECT book_id c, chapter ch, verse v, status, text, coalesce(rich_text,'') rt FROM translations
      WHERE (status != 'none' OR coalesce(rich_text,'') != '') AND text IS NOT NULL AND text != ''`).all();
  // compound names keep their hyphen (name-form-lib's rule): the token form this pass writes is the JOINED spelling, so
  // fieldy's "WaHaHar-Al" became "WaHaHaraal", fix-name-forms put the hyphen back, the next run removed it again — a
  // tug-of-war on Ezek 43:15 that failed Rebake's name-form gate on prod (2026-10-30)
  const NRS = loadNameRules();
  const hyphenNames = t => { if (!t) return t; let x = t;
    if (NRS.unhyphenRe) x = x.replace(NRS.unhyphenRe, (m, pre, name) => pre + (NRS.unhyphenTo.get(name) || name));
    if (NRS.hyphenRe) x = x.replace(NRS.hyphenRe, (m, pre, name) => pre + (NRS.hyphenTo.get(name) || name));
    return x; };
  const histIns = DRY ? null : PROV.historyWriter(tdb);   // replaced version keeps its own time + author (translation-provenance.cjs)
  const upd = DRY ? null : tdb.prepare(`UPDATE translations SET text = ?, rich_text = ?, updated_at = datetime('now') WHERE book_id = ? AND chapter = ? AND verse = ?`);
  const linkSel = tdb.prepare(`SELECT id, english_indices FROM translation_links WHERE book_id = ? AND chapter = ? AND verse = ?`);
  const linkUpd = DRY ? null : tdb.prepare(`UPDATE translation_links SET english_indices = ? WHERE id = ?`);
  // ── a saved row whose wording is still the machine's ────────────────────────────────
  // The Studio saves with status 'none' and writes rich_text; a row saved that way without
  // its English being rewritten (a gloss picked, a link tried, the clobber repair of
  // 2026-09-11) froze as a "saved verse": Isaiah 4:1 kept August's English order and its
  // [labels] while corpus.db already read "WaHaChazayaqaw (And shall take hold) Shabai
  // (seven) …". Such a row goes back to the machine text. A verse he REWROTE (his words
  // differ), formatted (rich text markup), linked by hand or marked in_progress/done is his
  // and keeps its order.
  const KEEP_ORDER = argv.includes('--keep-saved-order');
  const SAME = +val('--same-wording', '0.9');
  const plainWords = t => (String(t || '').replace(/<[^>]+>/g, ' ')
    .replace(/\b[A-Za-z][A-Za-z'’-]*\s*\(((?:[^()]|\([^()]*\))*)\)/g, ' $1 ').replace(/\[[^\]]*\]/g, ' ').toLowerCase().match(/[a-z']+/g) || []);
  const sameness = (a, b) => {
    if (!a.length || !b.length) return 0;
    const n = a.length, m = b.length; let prev = new Uint16Array(m + 1), cur = new Uint16Array(m + 1);
    for (let i = 1; i <= n; i++) { for (let j = 1; j <= m; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); [prev, cur] = [cur, prev]; }
    return 2 * prev[m] / (n + m);
  };
  const corpusText = cdb.prepare(`SELECT text FROM verses WHERE corpus='ENG' AND canon_id = ? AND CAST(chapter AS INTEGER) = ? AND CAST(verse AS INTEGER) = ? AND text IS NOT NULL AND text != ''`);
  const origSel = tdb.prepare(`SELECT coalesce(original_text,'') ot FROM translations WHERE book_id = ? AND chapter = ? AND verse = ?`);
  const ownLinks = tdb.prepare(`SELECT count(*) n FROM translation_links WHERE book_id = ? AND chapter = ? AND verse = ? AND lang NOT LIKE '%auto%'`);
  const release = DRY ? null : tdb.prepare(`UPDATE translations SET text = ?, rich_text = '', original_text = ?, updated_at = datetime('now') WHERE book_id = ? AND chapter = ? AND verse = ?`);
  let released = 0, woven = 0, respelled = 0; const releasedRefs = [], keptOrder = [];
  // ── YOUR SAVED VERSES IN HEBREW ORDER (fieldy, 2026-10-22) ─────────────────────────────
  // "this is too much english not in glosses. I now want to have the exact hebrew order and all
  // and i will make the glosses work — the stray 'of, was, etc' should not be standalone english
  // words but appropriately contextually correctly consumed into a gloss". Every saved verse from
  // Gen 3 on goes through interlinear(): every Hebrew word in order (a word your English never
  // named shows its chip gloss / placeholder), each English word YOU wrote inside the brackets of
  // the word it goes with ("of" with the word before it, "the" / "and" / a preposition with the word
  // after, the rest with its clause). Nothing of yours is dropped. History row first, links follow
  // their words (reorderMap); <div>-only rich text is re-wrapped. --keep-saved-order turns it off.
  let reordered = 0; const notReordered = [];
  const ORIG_S = MF.loadOrigEnglish(cdb, __dirname);   // which brackets are the WEB's own (unnest)
  const tidyG = g => String(g || '').replace(/\[[^\]]*\]/g, ' ').replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\/]+|[\s\/]+$/g, '').trim();
  // his lexicon / homographs first (𐤂𐤌 "indeed / moreover", 𐤀𐤍𐤊𐤉 "I"), else the chip, else his placeholder
  let SLEX = {}, SHOM = {};
  try { SLEX = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'lexicon.json'), 'utf8')); } catch { SLEX = {}; }
  try { SHOM = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'homographs.json'), 'utf8')); } catch { SHOM = {}; }
  const savedGloss = h => {
    const root = h.comps.find(c => c.css === 'root' || c.css === 'mod-nmpr') || h.comps.find(c => /^mod-/.test(c.css || '') && c.css !== 'mod-conj' && c.css !== 'mod-art') || h.comps[h.comps.length - 1];
    const rp = root ? (root.true_root || root.paleo) : '';
    let g = (rp && typeof SHOM[`${rp}_${h.sn}`] === 'string' && tidyG(SHOM[`${rp}_${h.sn}`])) || (rp && typeof SLEX[rp] === 'string' && tidyG(SLEX[rp])) || (root ? tidyG(root.translation) : '');
    if (!g || /^\[.*\]$/.test(g)) g = root ? root.paleo : '';
    return g ? MF.weave(h, g) : '';
  };
  // a pair written with Paleo letters as its word ("𐤀𐤕 (the entirety of)") is that Hebrew word
  const paleoPairs = (t, ws) => t.replace(/([\u{10900}-\u{1091F}]+)(\s*\()/gu, (m, p, rest) => {
    const h = ws.find(x => x.comps.map(c => c.paleo).join('') === p || (x.word_raw && x.word_raw === p));
    return h ? h.form + rest : m;
  });
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const divOnly = rt => /<[a-z]/i.test(rt) && !/<(?!\/?(div|br)\b)[a-z\/][^>]*>/i.test(rt);
  tdb.transaction(() => {
    for (const r of rows) {
      if (!MF.modformApplies(r.c, r.ch)) continue;
      seen++;
      // Hosea 2:11 on the site is Hebrew 2:13: its words and machine text live under the Masoretic number.
      const [mc, mch, mv] = r.c <= 39 ? VS.siteToMt(r.c, r.ch, r.v) : [r.c, r.ch, r.v];
      const ws = hebWords(mc, mch, mv);
      // (3) his wording, or the machine's?
      if (!KEEP_ORDER && (r.status || 'none') === 'none' && !/<[a-z!/]/i.test(r.rt) && !ownLinks.get(r.c, r.ch, r.v).n) {
        const ct = corpusText.get(mc, mch, mv), ot = origSel.get(r.c, r.ch, r.v);
        const like = ct && ot && ot.ot ? sameness(plainWords(r.text), plainWords(ot.ot)) : 0;
        if (ct && like >= SAME && ct.text !== r.text) {
          released++; releasedRefs.push(`${r.c}:${r.ch}:${r.v}`);
          samples.push(`${r.c}:${r.ch}:${r.v}  (machine wording, ${Math.round(like * 100)}% — back to the machine text)\n    was: ${r.text}\n    now: ${ct.text}`);
          if (!DRY) { histIns.run(r.c, r.ch, r.v, r.status, r.text, r.rt); release.run(ct.text, ct.text, r.c, r.ch, r.v); }
          continue;
        }
        if (ct && /[A-Za-z]\)\s+[a-z]+\s+[A-Za-z]/.test(r.text)) keptOrder.push(`${r.c}:${r.ch}:${r.v} (${Math.round(like * 100)}% machine wording)`);
      }
      // (1) + (2), then the forms
      const u = MF.unlabel(r.text, ws); woven += u.n;
      const eng0 = ORIG_S.get(`${r.c}|${+r.ch}|${+r.v}`) || '';
      const t1r = MF.respellRetired(u.text); if (t1r !== u.text) respelled++;
      // every NAME glossed with the English its verse uses ("Yawasap (Joseph)"); his own gloss of a name is kept
      const ngS = nameGlosses(t1r, NRS, eng0); const t1 = ngS.fixed; namesGlossed += ngS.hits.length;
      const t2 = MF.mergeModforms(t1, ws);
      const fixRich = x => MF.joinFolded(MF.mergeModforms(nameGlosses(MF.respellRetired(MF.unlabel(x, ws).text), NRS, eng0).fixed, ws).text, ws).text;
      let moved = false;
      if (!KEEP_ORDER && ws.length) {
        const il = MF.interlinear(paleoPairs(t2.text, ws), ws, savedGloss, { maxResidue: 99, saved: true });
        if (il.ok) { if (il.text !== t2.text) { t2.text = il.text; moved = true; reordered++; } }
        else notReordered.push(`${r.c}:${r.ch}:${r.v} (${il.why})`);
      }
      // no gloss inside a gloss, no stray one-word bracket — before fix-name-forms sees the verse
      { const u2 = MF.unnest(t2.text, ORIG_S.get(`${r.c}|${+r.ch}|${+r.v}`) || ''); if (u2 !== t2.text) { t2.text = u2; moved = true; } }
      // the display's joined words written as one pair (his saved wording is kept inside the joined gloss)
      { const j = MF.joinFolded(t2.text, ws); if (j.joined) { t2.text = j.text; moved = true; joinedWords += j.joined; joinedVerses++; } joinSkippedNames += j.skippedNames; }
      t2.text = hyphenNames(t2.text);
      const rich = hyphenNames(!r.rt ? r.rt : (r.rt === r.text ? t2.text : (moved && divOnly(r.rt) ? `<div>${esc(t2.text)}</div>` : fixRich(r.rt))));
      if (t2.text === r.text && rich === r.rt) continue;
      changed++; pairs += t2.n;
      samples.push(`${r.c}:${r.ch}:${r.v}\n    was: ${r.text}\n    now: ${t2.text}`);
      if (DRY) continue;
      histIns.run(r.c, r.ch, r.v, r.status, r.text, r.rt);
      upd.run(t2.text, rich, r.c, r.ch, r.v);
      const map = moved ? reorderMap(r.text, t2.text) : indexMap(r.text, t2.text);
      for (const l of linkSel.all(r.c, r.ch, r.v)) {
        let ix; try { ix = JSON.parse(l.english_indices || '[]'); } catch { continue; }
        const nix = [...new Set(ix.map(i => (i >= 0 && i < map.length) ? map[i] : i))];
        if (JSON.stringify(nix) !== JSON.stringify(ix)) { linkRows++; linkUpd.run(JSON.stringify(nix), l.id); }
      }
    }
  })();
  console.log(`saved verses: ${woven} [label](s) woven into their English, ${respelled} verse(s) respelled (reading-form-rules.json), ` +
              `${released} saved without a rewrite handed back to the machine text (Hebrew word order)${released ? ': ' + releasedRefs.join(' ') : ''}`);
  if (keptOrder.length) console.log(`  kept as you wrote them, English outside the brackets (${keptOrder.length}): ${keptOrder.join(', ')}`);
  console.log(`  Hebrew order: ${reordered} saved verse(s) put in Hebrew word order, every English word in a gloss` +
              (notReordered.length ? `; NOT reordered (${notReordered.length}): ${notReordered.join(', ')}` : ''));
  tdb.close();
  console.log(`  names glossed in your saved verses: ${namesGlossed.toLocaleString()}`);
  console.log(`  joined words (the display's) in your saved verses: ${joinedWords.toLocaleString()} pairs in ${joinedVerses.toLocaleString()} verses; ${joinSkippedNames.toLocaleString()} left apart before a name`);
  console.log(`modification forms (your saved verses, Gen 3 on): ${changed} of ${seen} verses merged, ${pairs} words upgraded, ` +
              `${linkRows} link rows re-indexed${DRY ? ' (dry run — nothing written)' : ' — the old wording of each is in translation_history'}`);
}
for (const s of samples.slice(0, SAVED ? 400 : (argv.includes('--only') ? 99 : 8))) console.log('  ' + s);
cdb.close(); sdb.close();

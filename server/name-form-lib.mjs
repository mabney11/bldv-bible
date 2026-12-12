// name-form-lib.mjs — one implementation of the name-form rules, shared by the
// deploy gate (verify-name-forms.mjs) and the repair (fix-name-forms.mjs).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function loadRules() {
  const rules = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'name-form-rules.json'), 'utf8'));
  const nm = JSON.parse(readFileSync(path.join(__dirname, 'name-map-expanded.json'), 'utf8'));
  const single = nm.single || {};
  const must = Object.fromEntries(Object.entries(rules.must || {}).map(([k, v]) => [k, [].concat(v)]));
  const mustRe = Object.keys(must).length ? new RegExp(`([A-Za-z'\\-]+) \\((${Object.keys(must).map(esc).join('|')})\\)`, 'g') : null;
  const dah = rules.divineAsHuman || {};
  const heads = dah.heads || [];
  const divineGl = new Set(dah.divineGlosses || []);
  const dahRe = heads.length ? new RegExp(`(?<![A-Za-z'\\-])(${heads.map(esc).join('|')}) \\(([A-Z][a-z][A-Za-z'\\-]*)\\)`, 'g') : null;   // not the end of a joined word ("Hayakal-Yahawah (Temple)", Haggai 2:18)
  const forbidden = (rules.forbidden || []).map(f => ({ re: new RegExp(f.pattern, 'g'), why: f.why }));
  // replace: a plain rewrite — YHWH / Jehovah / the LORD → "Yahawah ()". One word for one
  // word plus the "()" marker, which the link tokeniser (/[A-Za-z…'-]+/) does not count.
  const replace = (rules.replace || []).map(f => ({ re: new RegExp(f.pattern, 'g'), to: f.to, why: f.why }));
  // bare names: KJV spellings → the app's transliteration (translit of the Hebrew root)
  const bn = rules.bareNames || {};
  const skip = new Set(bn.skip || []);
  const minLen = bn.minLen || 4;
  // A key that is itself one of the app's transliterations is NOT a KJV name: the map
  // carries "Yasharaal" → "Yashar-Al" (the joined form → the hyphenated form) so that
  // re-substitution is idempotent, and hyphenate-compound-names --apply turned those
  // self-entries from v === k into v !== k. Treating them as bare names rewrote every
  // "Yasharaal" into "Yashar-Al (Yasharaal)" — a transliteration glossed with itself —
  // and failed the 2026-09-09 prod deploy with 21,717 hits. Skip any key that is a value
  // of the map (a rendering, not an English name) or whose value is only its hyphenation.
  const renderings = new Set(Object.values(single).map((v) => String(v).replace(/-/g, '').toLowerCase()));
  // …and the joined forms the hyphenation allowlist replaced (Yasharaal → Yashar-Al): those
  // keys were renderings before the allowlist rewrote their values.
  try {
    const allow = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'compound-hyphenation.json'), 'utf8'));
    for (const r of Object.values(allow)) { if (r && r.from) renderings.add(String(r.from).toLowerCase()); if (r && r.to) renderings.add(String(r.to).replace(/-/g, '').toLowerCase()); }
  } catch { /* no allowlist — nothing to add */ }
  const bare = new Map();
  for (const [k, v] of Object.entries(single)) {
    if (!(k.length >= minLen && /^[A-Z][a-z]+$/.test(k) && v && v !== k && !skip.has(k))) continue;
    if (renderings.has(k.toLowerCase()) || String(v).replace(/-/g, '').toLowerCase() === k.toLowerCase()) continue;
    bare.set(k, v);
  }
  const phrases = new Map();
  for (const [k, v] of Object.entries(nm.phrases || {})) if (/^[A-Z][A-Za-z]+(?:[ -][A-Z][A-Za-z]+)+$/.test(k) && v && !skip.has(k)) phrases.set(k, v);
  // gold headword markers: the reader paints "Word ()" gold — the words that take an empty
  // gloss are server/lexicon/auto-gloss-words.json (520, from the 2026-08-29 migration)
  let gold = new Set();
  try { gold = new Set(JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'auto-gloss-words.json'), 'utf8'))); } catch { /* none */ }
  // ── compound names (fieldy 2026-09-09: "Bayath-Lacham should be that in all writings;
  //    Yashar-Al (Israel) when being glossed") — from lexicon/compound-hyphenation.json:
  //    { from: joined form, to: hyphenated form, en: the English it is glossed with }
  //    hyphenRe  : the joined form anywhere → the hyphenated form ("Yasharaal" → "Yashar-Al")
  //    selfGloss : "Yashar-Al (Yasharaal)" / "Yashar-Al (Yashar-Al)" → "Yashar-Al (Israel)"
  //    bareTr    : a bare hyphenated name (no gloss after it) → "Yashar-Al (Israel)"
  let hyphenRe = null, hyphenTo = new Map(), selfGloss = null, selfGlossEn = new Map();
  let unhyphenRe = null; const unhyphenTo = new Map();
  const bareTr = new Map();
  try {
    const allow = JSON.parse(readFileSync(path.join(__dirname, 'lexicon', 'compound-hyphenation.json'), 'utf8'));
    const live = Object.values(allow).filter((r) => r && r.to && r.from && !r.skip);
    // A tombstone that keeps its from/to (fieldy 2026-10-16: "lets keep Abayam") undoes an
    // earlier hyphenation: "Ab-Yam" (with any glued proclitic) goes back to "Abayam".
    const back = Object.values(allow).filter((r) => r && r.skip && r.to && r.from && r.to !== r.from);
    if (back.length) {
      for (const r of back) unhyphenTo.set(r.to, r.from);
      unhyphenRe = new RegExp(`(?<![A-Za-z\\u00C0-\\u024F'-])((?:Wa|Ha|La|Ba|Ka|Ma|Sha|Mi)*)(${back.map((r) => esc(r.to)).sort((x, y) => y.length - x.length).join('|')})(?![A-Za-z\\u00C0-\\u024F'-])`, 'g');
    }
    if (live.length) {
      for (const r of live) { hyphenTo.set(r.from, r.to); if (r.en) { selfGlossEn.set(r.to, r.en); bareTr.set(r.to, r.en); } }
      // The joined form alone OR behind the proclitics the reading text glues onto a name
      // ("WaBayathaal (and Bethel)", "LaYasharaal") — the prefix is kept, the name hyphenated.
      hyphenRe = new RegExp(`(?<![A-Za-z\\u00C0-\\u024F'-])((?:Wa|Ha|La|Ba|Ka|Ma|Sha|Mi)*)(${live.map((r) => esc(r.from)).sort((a, b) => b.length - a.length).join('|')})(?![A-Za-z\\u00C0-\\u024F'-])`, 'g');
      selfGloss = new RegExp(`\\b(${live.map((r) => esc(r.to)).join('|')}) \\((?:${live.flatMap((r) => [esc(r.from), esc(r.to)]).join('|')})\\)`, 'g');
    }
  } catch { /* none */ }
  const glossed = new Map(Object.entries(rules.glossed || {}).filter(([k, v]) => !k.startsWith('_') && v));
  // every NAME's English names (build-name-glosses.mjs -> name-glosses.json), for nameGlosses — kept apart from
  // "glossed" (his hand list, which the gate enforces and which wins)
  let nameCands = new Map();
  try { nameCands = new Map(Object.entries(JSON.parse(readFileSync(path.join(__dirname, 'name-glosses.json'), 'utf8')))
          .filter(([k, v]) => !k.startsWith('_') && Array.isArray(v) && v.length && !glossed.has(k))); } catch { /* none */ }
  return { must, mustRe, heads, divineGl, dahRe, forbidden, replace, single, bare, phrases, gold, hyphenRe, hyphenTo, unhyphenRe, unhyphenTo, selfGloss, selfGlossEn, bareTr, glossed, nameCands };
}

// ── gold markers: "Yahawah" → "Yahawah ()" ─────────────────────────────────────
// Same rule as the 2026-08-29 gloss_engine: a word from auto-gloss-words.json gets
// " ()" when it is not already followed by "(" and the innermost open parenthesis
// (if any) is a plain aside, not some other word's gloss. A gloss frame is a "("
// that immediately follows a word; an aside is any other "(". "()" adds no word
// token, so translation_links are untouched. translation.db only — the corpus
// keeps names bare.
export function goldMarkers(text, R) {
  if (!text || !R.gold.size) return { fixed: text, hits: [] };
  const toks = [...text.matchAll(TOK)];
  const stack = [];          // true = gloss frame, false = aside
  const hits = []; let out = '', last = 0;
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i], w = m[0];
    // a gloss frame = "(" with nothing but whitespace between it and the word before it
    // ("Mashayach (Christ)"); "Mashayach!” (which is…" is an aside — punctuation intervenes
    if (w === '(') { const prev = toks[i - 1]; stack.push(!!(prev && prev[0] !== '(' && prev[0] !== ')' && text.slice(prev.index + prev[0].length, m.index).trim() === '')); continue; }
    if (w === ')') { stack.pop(); continue; }
    if (!R.gold.has(w)) continue;
    if (stack.length && stack[stack.length - 1]) continue;                  // inside another word's gloss
    const nxt = toks[i + 1];
    if (nxt && nxt[0] === '(' && text.slice(m.index + w.length, nxt.index).trim() === '') continue;   // already glossed
    const end = m.index + w.length;
    // possessive "Yahawah's" stays plain, as the corpus writes it
    if (text.slice(end, end + 2) === "'s" || text.slice(end, end + 2) === '\u2019s') continue;
    out += text.slice(last, end) + ' ()';
    last = end;
    hits.push({ text: w, fix: `${w} ()`, why: 'gold headword marker' });
  }
  out += text.slice(last);
  return { fixed: out, hits };
}

// ── bare names ────────────────────────────────────────────────────────────────
// Walk the verse token by token; outside every parenthesis, a KJV name that is not
// already the headword of a gloss ("Joseph (" …) becomes "Yawasap (Joseph)". The
// English word count grows by one per name (the gloss adds a token), so the
// returned `shifts` are the word indices after which translation_links'
// english_indices must move up by one — see fix-name-forms.mjs.
const TOK = /[A-Za-z\u00C0-\u024F'-]+|\(|\)/g;
export function bareNames(text, R) {
  if (!text || !R.bare.size) return { fixed: text, hits: [], shifts: [] };
  const toks = [...text.matchAll(TOK)];
  const hits = [], shifts = [];
  let depth = 0, wordIx = -1, out = '', last = 0;
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i], w = m[0];
    if (w === '(') { depth++; continue; }
    if (w === ')') { depth = Math.max(0, depth - 1); continue; }
    wordIx++;
    if (depth) continue;
    // two-word names first (Beth Shean, Obed Edom): the pair must both be bare
    const nxt = toks[i + 1];
    let name = null, to = null, span = 1;
    if (nxt && /^[A-Za-z]/.test(nxt[0]) && R.phrases.has(`${w} ${nxt[0]}`)) { name = `${w} ${nxt[0]}`; to = R.phrases.get(name); span = 2; }
    else if (R.bare.has(w)) { name = w; to = R.bare.get(w); }
    else if (R.bareTr && R.bareTr.has(w)) { name = R.bareTr.get(w); to = w; }   // "Yashar-Al" bare → "Yashar-Al (Israel)"
    if (!name) continue;
    const after = toks[i + span];
    if (after && after[0] === '(') continue;                   // already a headword
    const end = span === 2 ? nxt.index + nxt[0].length : m.index + w.length;
    out += text.slice(last, m.index) + `${to} (${name})`;
    last = end;
    hits.push({ text: to === w ? w : name, fix: `${to} (${name})`, why: to === w ? 'bare compound name — glossed with its English' : 'bare KJV name — never rendered' });
    shifts.push(wordIx + span - 1);                            // the gloss token lands after this word index
    if (span === 2) { i++; wordIx++; }
  }
  out += text.slice(last);
  return { fixed: out, hits, shifts };
}
/** english_indices (word positions) after inserting one token after each index in `shifts`. */
export function shiftIndices(indices, shifts) {
  return indices.map((ix) => ix + shifts.filter((s) => s < ix).length);
}

/** Which allowed form to use for a wrong one: keep a gentilic ending (-ay) when the list has one. */
function pickAllowed(allowed, wrong) {
  const tail = wrong.slice(-2);
  return allowed.find(a => a.endsWith(tail)) || allowed[0];
}

/** Scan one verse: { violations:[{text,fix,why}], fixed:string }. There is no warning tier — every rule fails. */
export function checkText(text, R) {
  const violations = [];
  let fixed = text;
  // Joined compound → hyphenated, everywhere (headword, bare, inside a quote): one token
  // either way, so translation_links' word indices are untouched.
  if (R.unhyphenRe) {
    fixed = fixed.replace(R.unhyphenRe, (m, pre, name) => { const to = pre + (R.unhyphenTo.get(name) || name); violations.push({ text: m, fix: to, why: 'compound name is written joined (hyphen removed by fieldy)' }); return to; });
  }
  if (R.hyphenRe) {
    fixed = fixed.replace(R.hyphenRe, (m, pre, name) => { const to = pre + (R.hyphenTo.get(name) || name); violations.push({ text: m, fix: to, why: 'compound name is written hyphenated' }); return to; });
  }
  if (R.mustRe) {
    fixed = fixed.replace(R.mustRe, (m, tr, name) => {
      if (R.must[name].includes(tr)) return m;
      const to = `${pickAllowed(R.must[name], tr)} (${name})`;
      violations.push({ text: m, fix: to, why: `must be ${R.must[name].map(a => `"${a} (${name})"`).join(' or ')}` });
      return to;
    });
  }
  if (R.dahRe) {
    fixed = fixed.replace(R.dahRe, (m, head, name) => {
      if (R.divineGl.has(name)) return m;
      const to = R.single[name];
      if (!to || R.divineGl.has(to)) return m;                 // no spelling on file → leave, don't guess
      const out = `${to} (${name})`;
      violations.push({ text: m, fix: out, why: `${head} is the divine name; ${name} is ${to}` });
      return out;
    });
  }
  for (const f of R.replace) {
    fixed = fixed.replace(f.re, (m) => { violations.push({ text: m, fix: f.to, why: f.why }); return f.to; });
  }
  // A rendering glossed with its own joined spelling — "Yashar-Al (Yasharaal)",
  // "Bayath-Lacham (Bayathalacham)" — is a transliteration explaining itself: the gloss goes.
  if (R.selfGloss) {
    fixed = fixed.replace(R.selfGloss, (m, to) => {
      const en = R.selfGlossEn.get(to);
      // no English on file: a name is glossed with itself, never left bare (fieldy 2026-12-11: "nothing should not be glossed")
      const out = en ? `${to} (${en})` : `${to} (${to})`;
      if (out === m) return m;
      violations.push({ text: m, fix: out, why: en ? `a transliteration glossed with itself — the gloss is the English, ${en}` : 'a transliteration glossed with its own joined spelling' });
      return out;
    });
  }
  // Displaced gloss: "Baarashabai (in) Beersheba" — the transliteration landed on the word
  // before the name and the name stayed bare. Put the word back and gloss the name:
  // "in Baarashabai (Beersheba)".
  fixed = fixed.replace(/\b([A-Z][a-z]+) \(([a-z][a-z' -]{0,20})\) ([A-Z][a-z]+)\b(?! \()/g, (m, tr, word, name) => {
    if (R.single[name] !== tr) return m;
    const to = `${word} ${tr} (${name})`;
    violations.push({ text: m, fix: to, why: 'displaced gloss — the transliteration sat on the word before the name' });
    return to;
  });
  // Inverted gloss: "Egypt (Matzarayam)" — the English got the headword and the Hebrew the
  // gloss. Swap them: "Matzarayam (Egypt)".
  fixed = fixed.replace(/\b([A-Z][a-z]+) \(([A-Z][a-z]+)\)/g, (m, name, tr) => {
    if (R.single[name] !== tr || R.single[tr] === name) return m;
    const to = `${tr} (${name})`;
    violations.push({ text: m, fix: to, why: 'inverted gloss — the transliteration is the headword' });
    return to;
  });
  for (const f of R.forbidden) {
    f.re.lastIndex = 0;
    const m = f.re.exec(fixed);
    if (m) violations.push({ text: m[0], fix: null, why: f.why });
  }
  return { violations, fixed };
}

// ── glossed divine names (fieldy 2026-10-01: "lets go ahead and gloss Alahayam (God),
// Yashawai (Jesus) Mashayach (Christ / Anointed One)") — lexicon/name-form-rules.json
// "glossed". Outside every parenthesis, such a word with no gloss, or with the empty gold
// marker "()", gets its gloss. The gloss adds English words, so `shifts` (as bareNames)
// lists, per added word, the word index it lands after — translation_links move up.
export function divineGlosses(text, R) {
  if (!text || !R.glossed || !R.glossed.size) return { fixed: text, hits: [], shifts: [] };
  const toks = [...text.matchAll(TOK)];
  const hits = [], shifts = [];
  // Only a GLOSS bracket — right after its word, nothing but space between ("Mashayach (Messiah)") —
  // counts as "inside". The WEB's own prose aside ("abyss?’ (that is, to bring Mashayach up…)")
  // is English: a name in it is glossed like anywhere else (Rom 10:7, 2026-10-30 — it was left
  // bare, given a gold "()", then the aside's brackets were dropped: "Mashayach ()").
  let depth = 0, wordIx = -1, out = '', last = 0;
  const kinds = [];
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i], w = m[0];
    if (w === '(') {
      const p = toks[i - 1];
      const gloss = !!(p && p[0] !== '(' && p[0] !== ')' && !text.slice(p.index + p[0].length, m.index).trim());
      kinds.push(gloss); if (gloss) depth++; continue;
    }
    if (w === ')') { if (kinds.pop()) depth = Math.max(0, depth - 1); continue; }
    wordIx++;
    if (depth || !R.glossed.has(w)) continue;
    const gl = R.glossed.get(w), n = (gl.match(/[A-Za-z\u00C0-\u024F'-]+/g) || []).length;
    const nx = toks[i + 1], nx2 = toks[i + 2];
    const between = nx ? text.slice(m.index + w.length, nx.index) : '';
    if (nx && nx[0] === '(' && !between.trim()) {
      if (!(nx2 && nx2[0] === ')' && !text.slice(nx.index + 1, nx2.index).trim())) continue;   // already glossed
      out += text.slice(last, m.index) + `${w} (${gl})`;
      last = nx2.index + 1; i += 2;
    } else {
      out += text.slice(last, m.index) + `${w} (${gl})`;
      last = m.index + w.length;
    }
    hits.push({ text: w, fix: `${w} (${gl})`, why: 'glossed divine name — never bare' });
    for (let k = 0; k < n; k++) shifts.push(wordIx);
  }
  out += text.slice(last);
  return { fixed: out, hits, shifts };
}

// ── every NAME glossed like any other Hebrew word (fieldy, 2026-10-30: "Treat the names the same as every other hebrew
// word -- no need for standalone hebrew names ... My text would have been 'Yawasap ()' if i didnt manually add 'Joseph'").
// A bare name or "Name ()" becomes "Yawasap (Joseph)": the English is the one the VERSE'S OWN English uses (Marayam is Mary
// in the Gospels, Miriam in Exodus); a verse whose English names none of them is left as it is (no guess); with no English
// at all, the name the WEB writes most. Same writing (and link `shifts`) as divineGlosses.
export function nameGlosses(text, R, verseEng = '') {
  if (!text || !R.nameCands || !R.nameCands.size) return { fixed: text, hits: [], shifts: [] };
  const map = new Map();
  for (const m of text.matchAll(TOK)) {
    const w = m[0]; if (map.has(w) || !R.nameCands.has(w)) continue;
    const cands = R.nameCands.get(w);
    let pick = null;
    if (verseEng) { for (const c of cands) { if (new RegExp(`(^|[^A-Za-z])${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`).test(verseEng)) { pick = c; break; } } }
    else pick = cands[0];
    if (pick) map.set(w, pick);
  }
  if (!map.size) return { fixed: text, hits: [], shifts: [] };
  return divineGlosses(text, { glossed: map });
}

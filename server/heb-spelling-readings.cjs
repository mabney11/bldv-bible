'use strict';
// heb-spelling-readings.cjs — corrections to the HEB edition by SPELLING (fieldy 2026-12-25, after Luke 11: "i am certain luke
// 11 is not the only place this is an issue, my entire corpus needs to be swept and hardened"). The list is
// lexicon/heb-spelling-readings.json: "word as written|the number it had been read with" -> [number, part of speech, chips,
// books it does not hold for]. One line corrects every place the word was read that way: 𐤁𐤏𐤅𐤋𐤌 "Elam" -> "in the age",
// 𐤄𐤅𐤎𐤉𐤐𐤅 "a reed" -> "they added". An occurrence set by hand keeps its reading. Also `al_imperfect`: 𐤀𐤋 right before a verb
// with a subject prefix is the prohibition "not" (H408), never the preposition "to" (H413).
const fs = require('fs'), path = require('path');
function applySpelling(result, H, file) {
    const st = { words: 0, al: 0, spellings: new Set(), ex: [] };
    let T; try { T = JSON.parse(fs.readFileSync(file || path.join(__dirname, 'lexicon', 'heb-spelling-readings.json'), 'utf8')); } catch (e) { st.missing = e.message; return st; }
    const READ = T.readings || {};
    const norm = sn => (sn ? 'H' + String(sn).replace(/^H+/i, '') : '');
    const at = new Map(); for (const o of result.occurrences) if (o.source === 'HEB') at.set(`${o.book_id}|${o.chapter}|${o.verse}|${o.token_ordinal}`, o);
    const kOf = o => `${o.word_raw}\u0000${o.strongs}\u0000${o.pos}\u0000${o.morph}`;
    const plan = [];   // decided first, on the readings as they came in
    for (const o of result.occurrences) {
        if (o.source !== 'HEB' || o.evidence === 'hand') continue;
        const one = (T.occurrences || {})[`${o.book_id}|${o.chapter}|${o.verse}|${o.token_ordinal}`];   // decided place by place (𐤌𐤌𐤍𐤅 "from him", not "from us")
        if (one) { plan.push([o, one, 'word']); continue; }
        const r = READ[`${o.word_raw}|${norm(o.strongs)}`];
        if (r) { if (!(r[3] || []).includes(+o.book_id)) plan.push([o, r, 'word']); continue; }
        if (T.al_imperfect && norm(o.strongs) === 'H413' && (o.word_raw === '𐤀𐤋' || o.word_raw === '𐤅𐤀𐤋')) {
            const n = at.get(`${o.book_id}|${o.chapter}|${o.verse}|${+o.token_ordinal + 1}`);
            if (n && n.pos === 'verb' && /^[𐤕𐤉𐤍𐤀]/u.test(n.word_raw) && [...n.word_raw].length > 2) plan.push([o, ['H408', 'nega', o.word_raw === '𐤀𐤋' ? [['𐤀𐤋', 'WORD']] : [['𐤅', 'And'], ['𐤀𐤋', 'WORD']]], 'al']);
        }
    }
    const made = new Map(), touched = new Set(), forms = new Map();
    for (const [o, r, kind] of plan) {
        const [sn, pos, chips] = r, was = norm(o.strongs) || 'none';
        // one word can be read with different endings in different verses (𐤀𐤁𐤉 "my father" / "father of"): each gets its own row
        const base = `${o.word_raw}\u0000${sn}\u0000${pos}\u0000${was}\u0000${kind}`, sig = JSON.stringify(chips), sigs = forms.get(base) || forms.set(base, []).get(base);
        if (!sigs.includes(sig)) sigs.push(sig); const nth = sigs.indexOf(sig), id = nth ? `${base}\u0000${nth}` : base;
        let v = made.get(id);
        if (!v) {
            const comps = H.chipsToComps(chips, sn, pos), head = comps.find(c => c.sn) || comps.find(c => c.css === 'mod-nmpr' || c.css === 'root') || comps[0];
            v = { word_raw: o.word_raw, strongs: sn, pos, morph: `${H.morphOf(chips, pos)}|spell=${was}${nth ? `|form=${nth}` : ''}`, rendered_paleo: comps.map(c => c.paleo).join(''), root_paleo: head.paleo,
                  all_strongs_json: JSON.stringify(sn ? [sn] : []), components_json: JSON.stringify(comps), tier: 'spelling', ambiguous: 0, count: 0 };
            made.set(id, v); result.surfaces.set(`spell\u0000${id}`, v);
        }
        touched.add(kOf(o)); v.count++;
        if (kind === 'al') st.al++; else { st.words++; st.spellings.add(`${o.word_raw}|${was}`); if (st.ex.length < 5 && !st.ex.some(x => x.startsWith(o.word_raw + ' '))) st.ex.push(`${o.word_raw} ${was}→${sn || 'name'}`); }
        o.strongs = sn; o.pos = pos; o.morph = v.morph; o.evidence = sn ? 'spelling' : 'name';
    }
    // a reading no word has any more leaves the table
    const left = new Set(); for (const o of result.occurrences) left.add(kOf(o));
    for (const [k, v] of result.surfaces) { const kk = kOf(v); if (touched.has(kk) && !left.has(kk)) result.surfaces.delete(k); }
    return st;
}
module.exports = { applySpelling };

'use strict';
// heb-not-aramaic.cjs — THE HEB EDITION IS HEBREW (fieldy 2026-12-25: "The hebrew needs to be treated like my OT hebrew and
// not the aramaic hebrew"). Only the Masoretic text's own Aramaic chapters (Ezra, Daniel, Jer 10:11, Gen 31:47 — source
// 'BHS') may carry an Aramaic Strong's number, an Aramaic label or Aramaic parsing. Every word of the HEB edition that was
// read with one (borrowed from a Daniel / Ezra token of the same spelling) takes the Hebrew number:
//   1. lexicon/heb-not-aramaic.json `words` (the word as written), then `numbers`;
//   2. the dictionary's own counterpart ("corresponding to H7965") when its root has the same letters (vowel letters aside);
//   3. else it stays and is listed in server/heb-aramaic-left.txt.
// The letters of a word never change. Used by build-surface-index.js (every build, etched readings too).
const fs = require('fs'), path = require('path');
const load = f => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return {}; } };
const norm = sn => { const m = /^H?0*(\d+)([a-z]?)$/i.exec(String(sn || '')); return m ? `H${m[1]}${m[2]}` : ''; };
const skel = t => [...String(t || '')].filter(c => c !== '𐤅' && c !== '𐤉').join('');
const bare = t => [...String(t || '')].filter(c => !'𐤅𐤉𐤄𐤀'.includes(c)).join('');
const subseq = (a, b) => { const A = [...a]; let i = 0; for (const c of b) if (i < A.length && A[i] === c) i++; return i === A.length; };

function make(opt = {}) {
    const ROOTS = opt.roots || load('lexicon/strongs-roots.json'), DICT = opt.dict || load('strongs-hebrew-paleo.json');
    const TAB = opt.table || load('lexicon/heb-not-aramaic.json');
    const LAB = load('heb-ai/labels.json');
    const keep = new Set(TAB.keep || []), spell = new Set(TAB.keep_spelling || []);
    // "Aramaic" in the derivation = the number IS an Aramaic word. H3778 Kasdim, H3448 Yishai … only mention it: they are used in the Hebrew text.
    const HEBREW_USED = new Set(['H1886', 'H192', 'H218', 'H3448', 'H3778', 'H3964', 'H5020', 'H6032', 'H6676', 'H7983', 'H8512']);
    const isAramaic = sn => { const k = norm(sn).replace(/[a-z]$/, ''); if (!k || HEBREW_USED.has(k)) return false; const e = DICT[k]; return !!e && /aramaic/i.test(`${e.derivation || ''} ${e.strongs_def || ''}`); };
    const forbidden = sn => isAramaic(sn) && !keep.has(norm(sn));
    const memo = new Map();
    const hebrewOf = sn0 => {   // Aramaic number -> Hebrew number, or ''
        const sn = norm(sn0); if (memo.has(sn)) return memo.get(sn);
        let out = (TAB.numbers || {})[sn] || '';
        if (!out) {
            let k = sn; const seen = new Set([sn]);
            for (let hop = 0; hop < 4 && !out; hop++) {
                const m = /(?:corresponding to|the same as|orthographical variation of)\s+(H\d+)/.exec((DICT[k] || {}).derivation || '');
                const t = m && norm(m[1]); if (!t || seen.has(t)) break; seen.add(t);
                if (!isAramaic(t)) { const a = bare(ROOTS[sn]), b = bare(ROOTS[t]); if (ROOTS[t] && (a ? a === b : ROOTS[sn] === ROOTS[t])) out = t; break; }
                k = t;
            }
        }
        memo.set(sn, out); return out;
    };
    // the root chip as it is drawn: the Strong's root with its dropped letters back, unless his lexicon keys the spelling itself
    const shownRoot = (letters, sn) => { const c = ROOTS[sn] || ''; return !spell.has(letters) && c && subseq(skel(letters), skel(c)) ? c : letters; };
    const WORD_CSS = { prep: 'mod-prep', conj: 'mod-conj', nega: 'mod-nega', prps: 'mod-prps', advb: 'mod-advb', inrg: 'mod-inrg', intj: 'mod-intj', prde: 'mod-prde' };
    const chipsToComps = (chips, sn, pos) => chips.map(([letters, label]) => {
        const [css0, text] = LAB[label] || ['mod-suff-unk', `[${label}]`];
        if (label === 'ROOT' || label === 'NAME' || label === 'WORD') return { paleo: label === 'WORD' ? letters : shownRoot(letters, sn), translit: '', translation: '', css: label === 'NAME' ? 'mod-nmpr' : label === 'WORD' ? (WORD_CSS[pos] || 'root') : 'root', sn };
        return { paleo: letters, translit: '', translation: text, css: css0 };
    });
    // the display's "does this particle carry a pronoun" rule reads the morph (𐤔𐤋𐤅 "his" must not join the next word)
    const morphOf = (chips, pos) => { const f = new Set(); for (const [, l] of chips) { const css = (LAB[l] || [''])[0]; if (/^prs-/.test(css)) f.add('prs'); if (/^pfm-/.test(css)) f.add('pfm'); if (/^(nme|vbe|uvf)-/.test(css)) f.add('nme'); } return [`sp=${pos || 'subs'}`, ...[...f].map(x => `${x}=heb`)].join('|'); };
    const posOf = (sn, pos) => /^(prep|conj|advb|prde|intj|inrg|nega|prps)$/.test(pos || '') ? (/^\W*(properly,?\s*)?to\s/i.test((DICT[sn] || {}).strongs_def || '') ? 'verb' : 'subs') : pos;
    /** One surface -> { sn, pos, comps } as Hebrew, or null (nothing Aramaic about it), or { left: true }. */
    const fixWord = (word, sn0, pos, comps) => {
        const sn = norm(sn0);
        const label = comps.some(c => c && /\(Aramaic\)/.test(c.translation || ''));
        const relabel = cs => cs.map(c => c && /\(Aramaic\)/.test(c.translation || '') ? { ...c, translation: '', css: 'nme-own' } : c);
        if (!forbidden(sn)) return label ? { sn: sn0, pos, comps: relabel(comps), labelOnly: true } : null;
        const hand = (TAB.words || {})[word];
        if (hand) return { sn: hand[0], pos: hand[1], comps: chipsToComps(hand[2], hand[0], hand[1]), morph: morphOf(hand[2], hand[1]) };
        const to = hebrewOf(sn);
        if (!to) return { left: true, sn: sn0, pos, comps: relabel(comps), labelOnly: label };
        const cs = relabel(comps).map(c => ({ ...c }));
        let i = cs.findIndex(c => c && c.css !== 'nme-own' && (norm(c.sn) === sn || (c.css === 'root' && !c.sn)));
        if (i < 0) i = cs.findIndex(c => c && c.paleo && c.paleo === ROOTS[sn]);   // an Aramaic particle's chip carries no number (𐤃𐤉, 𐤒𐤁𐤋)
        if (i < 0) return { sn: to, pos: posOf(to, pos), comps: cs };
        const pre = cs.slice(0, i).map(c => c.paleo || '').join(''), post = cs.slice(i + 1).map(c => c.paleo || '').join('');
        const fits = word.startsWith(pre) && word.endsWith(post) && word.length > pre.length + post.length;
        let written = fits ? word.slice(pre.length, word.length - post.length) : '';
        const canon = ROOTS[to] || '';
        // an ending the Hebrew root holds itself (𐤌𐤋𐤊𐤅 + 𐤕 -> 𐤌𐤋𐤊𐤅𐤕) goes back into the root
        const nx = cs[i + 1];
        if (written && nx && nx.paleo && canon && skel(written) !== skel(canon) && skel(written + nx.paleo) === skel(canon)) { written += nx.paleo; cs.splice(i + 1, 1); }
        const paleo = written ? shownRoot(written, to) : (bare(ROOTS[sn]) === bare(canon) ? canon : cs[i].paleo);
        const { true_root, lemmaTranslit, gloss_src, translation, ...rest } = cs[i];
        cs[i] = { ...rest, paleo, true_root: spell.has(paleo) ? paleo : (paleo === canon ? canon : (subseq(skel(paleo), skel(canon)) ? canon : paleo)), translit: '', translation: '', sn: to };
        // an Aramaic particle (𐤒𐤁𐤋 "before", pos conj) read as the Hebrew word (𐤒𐤁𐤋 "receive") is that word's kind
        if (cs[i].css !== 'mod-nmpr') cs[i].css = 'root';
        return { sn: to, pos: posOf(to, pos), comps: cs };
    };
    /** Every HEB surface + its occurrences. result = { surfaces: Map, occurrences: [] } (heb-align's). */
    const applyAll = result => {
        const st = { surfaces: 0, words: 0, labels: 0, left: 0, leftRows: [], ex: [] };
        const occBy = new Map(); const kOf = o => `${o.word_raw}\u0000${o.strongs}\u0000${o.pos}\u0000${o.morph}`;
        for (const o of result.occurrences) { if (o.source !== 'HEB') continue; const k = kOf(o); (occBy.get(k) || occBy.set(k, []).get(k)).push(o); }
        for (const v of result.surfaces.values()) {
            let comps; try { comps = JSON.parse(v.components_json || '[]'); } catch { continue; }
            const r = fixWord(v.word_raw, v.strongs, v.pos, comps); if (!r) continue;
            const occ = occBy.get(kOf(v)) || [];
            v.components_json = JSON.stringify(r.comps);
            if (r.left) { st.left += occ.length; st.leftRows.push(`${occ.length}\t${v.word_raw}\t${v.strongs}\t${((DICT[norm(v.strongs)] || {}).strongs_def || '').slice(0, 50)}\t${occ.slice(0, 5).map(o => `${o.book_id}:${o.chapter}:${o.verse}`).join(' ')}`); continue; }
            if (r.labelOnly) { st.labels++; continue; }
            // its tags were an Aramaic word's: no determined state, and a morph of its own so no other reading shares the row
            const morph = `${String(r.morph || v.morph || '').replace(/(^|\|)st=d(?=\||$)/, '$1st=a')}|was=${norm(v.strongs)}`;
            if (st.ex.length < 5) st.ex.push(`${v.word_raw} ${norm(v.strongs)}→${r.sn || 'name'}`);
            for (const o of occ) { o.strongs = r.sn; o.pos = r.pos; o.morph = morph; if (o.evidence === 'contradicted') o.evidence = 'guess'; }
            v.strongs = r.sn; v.pos = r.pos; v.morph = morph;
            v.all_strongs_json = JSON.stringify(r.sn ? [r.sn] : []);
            v.rendered_paleo = r.comps.map(c => c.paleo || '').join('');
            const head = r.comps.find(c => c.css === 'root') || r.comps.find(c => c.sn) || r.comps[0]; if (head) v.root_paleo = head.true_root || head.paleo;   // the root chip, never a preposition that carries a number
            st.surfaces++; st.words += occ.length;
        }
        st.leftRows.sort((a, b) => parseInt(b) - parseInt(a));
        return st;
    };
    return { isAramaic, forbidden, hebrewOf, shownRoot, chipsToComps, morphOf, fixWord, applyAll };
}
module.exports = { make };

#!/usr/bin/env node
// verify-presented-verses.mjs — the PRESENTED gate (2026-12-10, fieldy: "If Im presenting it I need consistent
// English/Hebrew/Paleo no exceptions they all need to say the same thing when looking at the raw hebrew").
// Every book the reader lists (a canon_id in corpus.db) that has no Masoretic tokens (the Masoretic books are judged by
// verify-site-verses / verify-english-versification): for every verse,
//   A. its Hebrew words are SERVED: a verse in the index (surface-index.db, source HEB — what the Reader / Detailed Verse /
//      Parallel draw, and the Paleo tab is the same words) is also in corpus.db tokens_nt (what Translation Studio reads
//      and links against). ALWAYS FATAL — the fix is `node sync-heb-tokens.mjs --apply` (tokens_nt = a copy of the index).
//      Found: 70 books (2 Adam and Eve, Melchizedek, the Testaments, Meqabyan …) baked but never copied — the Hebrew and
//      Paleo tabs said "no Hebrew source text" while the English was written from those very words.
//   B. a verse with English has Hebrew words, and a verse with Hebrew words has English; a listed book has text at all.
//      Known gaps are counted per book in lexicon/presented-verses-baseline.json — a WORKLIST that can only shrink: a book
//      whose count rises, or a new book with a gap, FAILS. --update-baseline writes the current counts (after fixing some).
// English = corpus.db ENG rows (what the reader lists) + translation.db rows with text. Read only.
// Usage: node verify-presented-verses.mjs [corpus.db] [surface-index.db] [translation.db] [--report f] [--baseline f] [--update-baseline]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const pos = args.filter((a, i) => !a.startsWith('--') && !(i && ['--baseline', '--report'].includes(args[i - 1])));
const CORPUS = pos[0] || path.join(here, 'corpus.db');
const INDEX = pos[1] || path.join(here, 'surface-index.db');
const TRANS = pos[2] || path.join(here, 'translation.db');
const BASE = opt('--baseline') || path.join(here, 'lexicon', 'presented-verses-baseline.json');
const REPORT = opt('--report') || path.join(here, 'presented-verses-report.txt');
const UPDATE = args.includes('--update-baseline');

const cdb = new Database(CORPUS, { readonly: true });
const sdb = new Database(INDEX, { readonly: true });
const tdb = fs.existsSync(TRANS) ? new Database(TRANS, { readonly: true }) : null;
const key = (c, v) => `${c}:${v}`;
const add = (m, b, k) => { let s = m.get(b); if (!s) m.set(b, s = new Set()); s.add(k); };
const num = x => { const n = Number(x); return Number.isFinite(n) ? Math.trunc(n) : null; };

const masoretic = new Set(cdb.prepare(`SELECT DISTINCT book_id FROM tokens_bhs`).pluck().all());
const names = new Map();
for (const id of cdb.prepare(`SELECT DISTINCT canon_id FROM verses WHERE canon_id IS NOT NULL`).pluck().all()) names.set(id, '');
try {   // the reader's own names (book-order.json)
    for (const b of JSON.parse(fs.readFileSync(path.join(here, 'book-order.json'), 'utf8')).order || []) if (names.has(b.id)) names.set(b.id, b.name || '');
} catch { /* ids only */ }
const listed = [...names.keys()].filter(b => !masoretic.has(b)).sort((a, b) => a - b);

const eng = new Map(), heb = new Map(), nt = new Map();
for (const r of cdb.prepare(`SELECT canon_id AS b, chapter AS c, verse AS v FROM verses WHERE corpus = 'ENG' AND canon_id IS NOT NULL`).iterate()) {
    const c = num(r.c), v = num(r.v); if (c != null && v != null && !masoretic.has(r.b)) add(eng, r.b, key(c, v));
}
if (tdb) for (const r of tdb.prepare(`SELECT book_id AS b, chapter AS c, verse AS v FROM translations WHERE TRIM(COALESCE(text, '')) <> ''`).iterate())
    if (!masoretic.has(r.b)) add(eng, r.b, key(r.c, r.v));
const srcCol = sdb.prepare(`PRAGMA table_info(surface_occurrences)`).all().some(c => c.name === 'source');
for (const r of sdb.prepare(`SELECT DISTINCT book_id AS b, chapter AS c, verse AS v FROM surface_occurrences${srcCol ? ` WHERE source = 'HEB'` : ''}`).iterate())
    if (!masoretic.has(r.b)) add(heb, r.b, key(r.c, r.v));
const hasNt = cdb.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='tokens_nt'`).get();
if (hasNt) for (const r of cdb.prepare(`SELECT DISTINCT book_id AS b, chapter AS c, verse AS v FROM tokens_nt`).iterate()) add(nt, r.b, key(r.c, r.v));
cdb.close(); sdb.close(); tdb?.close();

const sortRefs = s => [...s].sort((a, b) => { const [ac, av] = a.split(':').map(Number), [bc, bv] = b.split(':').map(Number); return ac - bc || av - bv; });
const span = refs => {      // "2:1-30, 3:4" — runs of consecutive verses in one chapter
    const out = []; let start = null, prev = null;
    for (const r of refs) {
        const [c, v] = r.split(':').map(Number);
        if (prev && prev[0] === c && prev[1] + 1 === v) { prev = [c, v]; continue; }
        if (start) out.push(start[1] === prev[1] ? `${start[0]}:${start[1]}` : `${start[0]}:${start[1]}-${prev[1]}`);
        start = prev = [c, v];
    }
    if (start) out.push(start[1] === prev[1] ? `${start[0]}:${start[1]}` : `${start[0]}:${start[1]}-${prev[1]}`);
    return out.join(', ');
};

const now = { _note: 'verify-presented-verses.mjs --update-baseline. Per book (canon id): verses with English but no Hebrew, with Hebrew but no English, and books listed with no English and no Hebrew. A worklist: counts may only go down. Do not edit by hand.', books: {} };
const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : null;
const lines = [], fatal = [];
let tNotServed = 0, tEngNoHeb = 0, tHebNoEng = 0, tEmpty = 0;
for (const b of listed) {
    const E = eng.get(b) || new Set(), H = heb.get(b) || new Set(), N = nt.get(b) || new Set();
    const notServed = sortRefs([...H].filter(k => !N.has(k)));
    const engNoHeb = sortRefs([...E].filter(k => !H.has(k)));
    const hebNoEng = sortRefs([...H].filter(k => !E.has(k)));
    const empty = !E.size && !H.size;
    const label = `${names.get(b) || '?'} (${b})`;
    tNotServed += notServed.length; tEngNoHeb += engNoHeb.length; tHebNoEng += hebNoEng.length; if (empty) tEmpty++;
    if (notServed.length) fatal.push(`${label}: ${notServed.length} verses have Hebrew in the index but not in tokens_nt (Studio has no words for them) — ${span(notServed).slice(0, 160)}`);
    const cur = { engNoHeb: engNoHeb.length, hebNoEng: hebNoEng.length, empty: empty ? 1 : 0 };
    if (cur.engNoHeb || cur.hebNoEng || cur.empty) now.books[b] = { name: names.get(b) || '', ...cur };
    const was = base?.books?.[b] || { engNoHeb: 0, hebNoEng: 0, empty: 0 };
    for (const k of ['engNoHeb', 'hebNoEng', 'empty'])
        if (base && cur[k] > (was[k] || 0)) fatal.push(`${label}: ${k} ${cur[k]} (baseline ${was[k] || 0})`);
    if (empty) lines.push(`${label}: listed in the reader with NO English and NO Hebrew`);
    if (engNoHeb.length) lines.push(`${label}: ${engNoHeb.length} verses with English but no Hebrew — ${span(engNoHeb)}`);
    if (hebNoEng.length) lines.push(`${label}: ${hebNoEng.length} verses with Hebrew but no English — ${span(hebNoEng)}`);
}

const head = [
    `PRESENTED gate — ${listed.length} non-Masoretic books in the reader (Masoretic books: verify-site-verses)`,
    `  Hebrew baked but not in tokens_nt (FATAL, fix: node sync-heb-tokens.mjs --apply): ${tNotServed} verses`,
    `  English without Hebrew: ${tEngNoHeb} verses · Hebrew without English: ${tHebNoEng} verses · books with neither: ${tEmpty}`,
    base ? `  baseline: ${path.basename(BASE)} (counts may only go down)` : `  NO BASELINE — run with --update-baseline once to record today's gaps as the worklist`,
];
fs.writeFileSync(REPORT, [...head, '', ...(fatal.length ? ['FAILURES', ...fatal, ''] : []), 'GAPS (the worklist)', ...lines, ''].join('\n'));
if (UPDATE) {
    fs.writeFileSync(BASE, JSON.stringify(now, null, 1) + '\n');
    console.log(`PRESENTED gate: baseline written — ${Object.keys(now.books).length} books with gaps (${tEngNoHeb} English-only, ${tHebNoEng} Hebrew-only verses, ${tEmpty} empty books)`);
}
console.log(head.join('\n'));
if (!base && !UPDATE) fatal.push('no baseline (node verify-presented-verses.mjs --update-baseline)');
if (fatal.length) { console.log(`PRESENTED gate FAILED (${fatal.length}) — see ${path.basename(REPORT)}`); for (const f of fatal.slice(0, 12)) console.log('  ' + f); process.exit(1); }
console.log(`PRESENTED gate passed — ${path.basename(REPORT)}`);

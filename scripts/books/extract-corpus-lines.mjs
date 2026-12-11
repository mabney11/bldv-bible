// extract-corpus-lines.mjs — every verse of the reader's books as its two reading lines (data, not pictures):
//   heb = the Hebrew tab's transliteration line, pal = the Paleo tab's letters — built by src/lib/verseLines.js,
//   the same code the Detailed Verse page draws with. Read through the running server's API (/api/book-order,
//   /api/tokens, /api/translate/chapter), so it is exactly what the site serves. Nothing is written to the server.
//
// Not run directly: export-corpus-books.py bundles it with esbuild (it imports .jsx) and runs the bundle.
//   node <bundle> --base http://localhost:3000 --out books/.build/corpus-lines.jsonl [--books 1,2,40] [--jobs 6]
//
// Output, one JSON object per line:
//   {"book":1,"name":"Genesis"}                                   — a book starts
//   {"b":1,"c":1,"v":[[1,heb,pal],[2,heb,pal]…]}                   — a chapter
//     heb = [[before,[[css,alt,text]…],after]…]   pal = [[[[css,alt,paleo,isMark]…],mark]…]
import fs from 'node:fs';
import path from 'node:path';
import { withEnglishPunct } from '../../src/lib/englishPunct.js';
import { hebrewLineWords, paleoLineWords } from '../../src/lib/verseLines.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] != null ? args[i + 1] : d; };
const BASE = opt('--base', 'http://localhost:3000').replace(/\/+$/, '');
const OUT = opt('--out', 'books/.build/corpus-lines.jsonl');
const ONLY = opt('--books', '') ? new Set(opt('--books', '').split(',').map(Number)) : null;
const JOBS = Math.max(1, Number(opt('--jobs', 6)) || 6);

// A 429 (the server's rate limit) is waited out, as long as it takes — never a failure. ADMIN_KEY (env), when set, is sent
// as x-admin-key: the owner is not rate limited (and a run on the server's own machine is not either).
const HEADERS = process.env.ADMIN_KEY ? { 'x-admin-key': process.env.ADMIN_KEY } : {};
let warned429 = false;
async function getJSON(url, tries = 4) {
  for (let i = 1; ; i++) {
    let r;
    try {
      r = await fetch(url, { headers: HEADERS });
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise(res => setTimeout(res, 800 * i));
      continue;
    }
    if (r.status === 429) {
      const wait = Math.max(1, Number(r.headers.get('retry-after')) || 10);
      if (!warned429) { warned429 = true; console.log(`  rate limited by the server — waiting it out (restart the server to read at full speed)`); }
      await new Promise(res => setTimeout(res, wait * 1000));
      i--;                       // a 429 is not a failed try
      continue;
    }
    if (r.status === 404 || r.status === 410) return null;   // nothing served there (a chapter with no Hebrew)
    if (!r.ok) {
      if (i >= tries) throw new Error(`${url}: HTTP ${r.status}`);
      await new Promise(res => setTimeout(res, 800 * i));
      continue;
    }
    return await r.json();
  }
}

const packHeb = line => line.map(w => [w.before, w.parts.map(p => [p.css, p.alt ? 1 : 0, p.text]), w.after]);
const packPal = line => line.map(w => [w.glyphs.map(g => [g.css, g.alt ? 1 : 0, g.paleo, g.isMark ? 1 : 0]), w.mark]);

let missing = [];   // chapters of the current book the server serves no Hebrew for
async function chapterLines(book, ch) {
  const [tokens, tr] = await Promise.all([
    getJSON(`${BASE}/api/tokens?book=${book}&chapter=${ch}`),
    getJSON(`${BASE}/api/translate/chapter?book=${book}&chapter=${ch}`).catch(() => ({ verses: [] })),
  ]);
  if (tokens == null) missing.push(ch);
  const english = new Map(((tr && tr.verses) || []).map(v => [v.verse, v.text || '']));
  const byVerse = new Map();
  for (const w of Array.isArray(tokens) ? tokens : []) {
    if (w == null || w.verse == null) continue;
    if (!byVerse.has(w.verse)) byVerse.set(w.verse, []);
    byVerse.get(w.verse).push(w);
  }
  const verses = [];
  for (const v of [...byVerse.keys()].sort((a, b) => a - b)) {
    const words = withEnglishPunct(byVerse.get(v), english.get(v));
    const heb = packHeb(hebrewLineWords(words));
    const pal = packPal(paleoLineWords(words));
    if (heb.length || pal.length) verses.push([v, heb, pal]);
  }
  return verses;
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

const t0 = Date.now();
const books = (await getJSON(`${BASE}/api/book-order`)).filter(b => !ONLY || ONLY.has(b.id));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const tmp = OUT + '.tmp';
const fd = fs.openSync(tmp, 'w');
let nVerses = 0, nWords = 0;
const empty = [];
const gaps = [];   // "Book 51, 52" — listed chapters with no Hebrew served
for (const [bi, b] of books.entries()) {
  const first = Number(b.first) || 1, last = Number(b.last) || first;
  const chapters = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  missing = [];
  const lines = await pool(chapters, JOBS, c => chapterLines(b.id, c));
  if (missing.length) {
    missing.sort((x, y) => x - y);
    gaps.push(`${b.name} ${missing.join(', ')}`);
  }
  const withText = chapters.map((c, i) => [c, lines[i]]).filter(([, v]) => v.length);
  if (!withText.length) { empty.push(b.name); continue; }
  fs.writeSync(fd, JSON.stringify({ book: b.id, name: b.name }) + '\n');
  for (const [c, v] of withText) {
    fs.writeSync(fd, JSON.stringify({ b: b.id, c, v }) + '\n');
    nVerses += v.length;
    for (const [, heb] of v) nWords += heb.length;
  }
  process.stdout.write(`  [${bi + 1}/${books.length}] ${b.name}: ${withText.length} chapters\n`);
}
fs.closeSync(fd);
fs.renameSync(tmp, OUT);
console.log(`extract: ${nVerses} verses, ${nWords} words in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${OUT}`);
if (gaps.length) console.log(`  chapters with no Hebrew served (left out): ${gaps.join('; ')}`);
if (empty.length) console.log(`  no Hebrew words served (left out): ${empty.join(', ')}`);

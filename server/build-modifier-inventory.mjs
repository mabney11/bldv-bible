#!/usr/bin/env node
// build-modifier-inventory.mjs [surface-index.db] — every modification the server can bake, with its letters, how many words carry it
// and one verse to look at -> modifier-inventory.json, the list of Translation Studio's Modifiers window (fieldy 2026-12-24). Baked: the
// server only reads it. Run after build-surface-index.js (render-all does).
import Database from 'better-sqlite3';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ML from './modifier-labels.cjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const db = new Database(process.argv[2] || path.join(here, 'surface-index.db'), { readonly: true });
const occ = new Map();
for (const r of db.prepare(`SELECT source s, word_raw w, strongs n, pos p, morph m, count(*) c, min(book_id * 1000000 + chapter * 1000 + verse) f
    FROM surface_occurrences GROUP BY source, word_raw, strongs, pos, morph`).iterate()) occ.set([r.s, r.w, r.n, r.p, r.m].join('\u0000'), r);
const items = new Map();
for (const r of db.prepare(`SELECT source s, word_raw w, strongs n, pos p, morph m, components j FROM token_surfaces`).iterate()) {
  const o = occ.get([r.s, r.w, r.n, r.p, r.m].join('\u0000')); if (!o) continue;
  let comps; try { comps = JSON.parse(r.j); } catch { continue; }
  for (const c of comps) {
    const key = ML.keyOf(c); if (!key) continue;
    let it = items.get(key);
    if (!it) items.set(key, it = { key, css: c.css, labels: new Map(), letters: new Map(), count: 0, first: Infinity });
    it.count += o.c; if (o.f < it.first) it.first = o.f;
    const l = ML.bare(c.translation); it.labels.set(l, (it.labels.get(l) || 0) + o.c);
    if (c.paleo) it.letters.set(c.paleo, (it.letters.get(c.paleo) || 0) + o.c);
  }
}
const top = m => [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]);
const out = [...items.values()].sort((a, b) => b.count - a.count).map(i => ({
  key: i.key, css: i.css, label: top(i.labels)[0], letters: top(i.letters).slice(0, 4), count: i.count,
  ref: [Math.floor(i.first / 1e6), Math.floor(i.first / 1e3) % 1000, i.first % 1000] }));
if (!out.length) { console.error('✗ no modification found in the index'); process.exit(1); }
writeFileSync(path.join(here, 'modifier-inventory.json'), JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{') + '\n');
console.log(`modifier inventory: ${out.length} modifications (modifier-inventory.json)`);

#!/usr/bin/env node
// align-heb-to-english.mjs — re-key a book's Hebrew edition to the site's (English) verse numbers.
// fieldy (2026-12-10): "If Im presenting it I need consistent English/Hebrew/Paleo no exceptions". Several extra books carry
// a full Hebrew text numbered unlike the English (Jasher in Torah-portion paragraphs, Jubilees / Maccabees / Sirach … in
// finer or coarser verses), so the reading text was written from the wrong Hebrew verse (Jubilees 1:5 read "he saw the glory
// on Mount Sinai" = English 1:2-3). This splits the book's Hebrew WORD STREAM, in order, into the English verses:
//   every Hebrew word goes to exactly one English verse, none is dropped, added or reordered;
//   a split scores the words whose meaning the English verse names (his lexicon gloss + the Strong's renderings, names
//   included, weighted by rarity in the book) and a length prior (Hebrew words ∝ English words);
//   an English verse may get NO Hebrew only when the Hebrew lacks that content (a gap, listed — the backfill worklist).
// Input: rekey/export-rekey-input.py output. Output: <out>/<canon>.plan.json + <canon>.report.txt. Writes no database.
// Usage: node rekey/align-heb-to-english.mjs <input/canon.json> [--out dir] [--band N]
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const IN = args.find(a => a.endsWith('.json'));
const OUT = opt('--out', path.join(here, 'plans'));
const BAND = Number(opt('--band', 0)) || 0;
const data = JSON.parse(fs.readFileSync(IN, 'utf8'));
const S = path.join(here, '..');
const strongs = JSON.parse(fs.readFileSync(path.join(S, 'strongs-hebrew-paleo.json'), 'utf8'));
const roots = JSON.parse(fs.readFileSync(path.join(S, 'lexicon', 'strongs-roots.json'), 'utf8'));
const lexicon = JSON.parse(fs.readFileSync(path.join(S, 'lexicon', 'lexicon.json'), 'utf8'));
const homographs = JSON.parse(fs.readFileSync(path.join(S, 'lexicon', 'homographs.json'), 'utf8'));

const STOP = new Set(('a an the and or but of to in on at by for with from into upon unto as is are was were be been being it its he him his she her ' +
  'they them their we us our you your i me my mine this that these those there here which who whom whose what when where then than not no nor so ' +
  'also all any some shall will would should may might can could do did done have has had let thus said say says saying').split(' '));
const IRREG = Object.fromEntries(('taught:teach went:go gone:go came:come saw:see seen:see said:say gave:give given:give took:take taken:take ' +
  'made:make spoke:speak spake:speak spoken:speak brought:bring knew:know known:know ate:eat eaten:eat sat:sit stood:stand slew:slay slain:slay ' +
  'fled:flee built:build bore:bear born:bear begat:beget begot:beget found:find told:tell left:leave sent:send kept:keep heard:hear held:hold ' +
  'rose:rise risen:rise fell:fall fallen:fall thought:think sought:seek wrote:write written:write smote:smite smitten:smite drew:draw grew:grow ' +
  'chose:choose chosen:choose forgot:forget forgotten:forget dwelt:dwell lay:lie laid:lay led:lead fought:fight caught:catch bought:buy sold:sell ' +
  'broke:break broken:break wept:weep slept:sleep met:meet spent:spend struck:strike threw:throw thrown:throw blew:blow drank:drink sang:sing ' +
  'men:man women:woman children:child brethren:brother feet:foot teeth:tooth mice:mouse oxen:ox sheep:sheep').split(' ').map(x => x.split(':')));
const stem = w => {
  w = w.toLowerCase().replace(/[^a-z]/g, '');
  if (IRREG[w]) w = IRREG[w];
  if (w.length > 4) w = w.replace(/(ies|ied)$/, 'y').replace(/(ing|ed|es)$/, '');
  if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1);
  return w.slice(0, 5);
};
const words = t => (t || '').toLowerCase().replace(/\([^)]*\)/g, m => ' ' + m.slice(1, -1) + ' ').split(/[^a-z]+/).filter(x => x.length > 2 && !STOP.has(x));
const normName = t => (t || '').toLowerCase().replace(/[^a-z]/g, '');

// ── English side
// A virtual "verse 0" of the first chapter takes any Hebrew standing before the English begins (a prologue / heading the
// English has no verse for) — kept, never dropped; it is written as <first chapter>:0 like the site's superscriptions.
const eng = data.eng[0] && data.eng[0].v !== 0
  ? [{ c: data.eng[0].c, v: 0, e: '', virtual: true }, ...data.eng] : data.eng;
const engSets = eng.map(e => new Set(words(e.e).map(stem)));
const engNames = eng.map(e => new Set((e.e.match(/\b[A-Z][a-z]+/g) || []).map(normName)));
const df = new Map();
for (const s of engSets) for (const x of s) df.set(x, (df.get(x) || 0) + 1);
const idf = x => Math.log((eng.length + 1) / ((df.get(x) || 0) + 1));

// ── Hebrew side: stems a word's Strong's number can say in English
const snStems = new Map();
function stemsOf(sn) {
  if (!sn) return [];
  if (snStems.has(sn)) return snStems.get(sn);
  const n = Number(String(sn).replace(/\D/g, ''));
  if (n >= 9000) { snStems.set(sn, []); return []; }
  const e = strongs[sn] || strongs[sn.replace(/[a-z]$/, '')] || {};
  const root = roots[sn];
  const txt = [e.kjv_def, e.strongs_def, root && lexicon[root], root && homographs[`${root}_${sn}`]].filter(Boolean).join(' ');
  const st = [...new Set(words(txt.replace(/\[idiom\]|\{|\}/g, ' ')).map(stem))].slice(0, 40);
  snStems.set(sn, st);
  return st;
}
const heb = data.heb;
const W = [];                // real words
const attach = [];           // marks after a word: index into W
for (const h of heb) {
  if (!h.o) { if (W.length) attach.push([W.length - 1, h]); continue; }
  W.push(h);
}
const N = W.length, M = eng.length;
const wStems = W.map(h => stemsOf(h.sn));
const wName = W.map(h => (h.n ? normName(h.t) : ''));

function score(i, j) {
  let best = 0;
  for (const st of wStems[i]) if (engSets[j].has(st)) { const v = idf(st); if (v > best) best = v; }
  const nm = wName[i];
  if (nm && nm.length >= 3) for (const en of engNames[j]) if (en.length >= 3 && (en.startsWith(nm.slice(0, 3)) || nm.startsWith(en.slice(0, 3)))) { best = Math.max(best, 4); break; }
  return best;
}

// ── DP over verse boundaries
const engLen = eng.map(e => e.virtual ? 0.01 : Math.max(1, words(e.e).length + (e.e.match(/\b(the|and|of|to|in)\b/gi) || []).length * 0.4));
const totE = engLen.reduce((a, b) => a + b, 0);
const ratio = N / totE;
const exp = engLen.map(l => l * ratio);
const cum = [0]; for (let j = 0; j < M; j++) cum.push(cum[j] + exp[j]);
const band = BAND || Math.max(400, Math.round(N * 0.06));
const maxK = exp.map((x, j) => eng[j].virtual ? Math.round(N * 0.05) : Math.max(12, Math.round(x * 3.5 + 10)));
const LAMBDA = Number(opt('--lambda', 3));
const lenPen = (k, e) => { const r = Math.log((k + 1) / (e + 1)); return LAMBDA * r * r; };
const VIRTUAL_COST = 3;   // a prologue must pay for itself: its words must match nothing in 1:1 better
const lo = j => Math.max(0, Math.round(cum[j] - band)), hi = j => Math.min(N, Math.round(cum[j] + band));
// A word earns its own verse's match; a word that says nothing of its verse but names a NEIGHBOUR verse costs — that is
// what puts each boundary at the right word.
const NEIGH = 0.7;
const sc = (i, j) => {
  const m = score(i, j);
  if (m > 0) return m;
  const nb = Math.max(j > 0 ? score(i, j - 1) : 0, j + 1 < M ? score(i, j + 1) : 0);
  return -NEIGH * nb;
};
// prefix sums of score per verse over its reachable window
const win = [];
for (let j = 0; j < M; j++) {
  const a = lo(j), b = Math.min(N, hi(j + 1) + 1);
  const p = new Float64Array(b - a + 1);
  for (let i = a; i < b; i++) p[i - a + 1] = p[i - a] + sc(i, j);
  win.push({ a, p });
}
const segScore = (j, s, e) => {
  if (eng[j].virtual) return e === s ? 0 : -VIRTUAL_COST - 0.05 * (e - s);   // a prologue earns nothing, costs a little
  const w = win[j]; const ps = Math.max(0, s - w.a), pe = Math.min(w.p.length - 1, e - w.a);
  return (pe > ps ? w.p[pe] - w.p[ps] : 0) - lenPen(e - s, exp[j]);
};
let prev = new Map([[0, 0]]);           // boundary position -> best score
const back = [];
for (let j = 0; j < M; j++) {
  const cur = new Map(), bk = new Map();
  const l2 = j === M - 1 ? N : lo(j + 1), h2 = j === M - 1 ? N : hi(j + 1);
  for (let e = l2; e <= h2; e++) {
    let best = -Infinity, arg = -1;
    for (let k = 0; k <= maxK[j] && k <= e; k++) {
      const s = e - k;
      const ps = prev.get(s); if (ps === undefined) continue;
      const v = ps + segScore(j, s, e);
      if (v > best) { best = v; arg = s; }
    }
    if (arg >= 0) { cur.set(e, best); bk.set(e, arg); }
  }
  if (!cur.size) { console.error(`no path at verse ${eng[j].c}:${eng[j].v} — widen --band`); process.exit(2); }
  back.push(bk); prev = cur;
}
if (!prev.has(N)) { console.error('no path reaches the end of the Hebrew — widen --band'); process.exit(2); }
const bounds = [N];
for (let j = M - 1; j >= 0; j--) bounds.push(back[j].get(bounds[bounds.length - 1]));
bounds.reverse();                         // bounds[j] = first word of verse j
// ── plan
const marksAfter = new Map(); for (const [i, h] of attach) { if (!marksAfter.has(i)) marksAfter.set(i, []); marksAfter.get(i).push(h.w); }
const plan = [], gaps = [], rep = [];
let matched = 0;
for (let j = 0; j < M; j++) {
  const s = bounds[j], e = bounds[j + 1];
  const ws = [];
  for (let i = s; i < e; i++) { ws.push(W[i].w); for (const m of marksAfter.get(i) || []) ws.push(m); }
  const src = [];
  for (let i = s; i < e; i++) {
    const h = W[i], last = src[src.length - 1];
    if (last && last.c === h.c && last.v === h.v && last.to === h.o - 1) last.to = h.o; else src.push({ c: h.c, v: h.v, from: h.o, to: h.o });
    if (score(i, j) > 0) matched++;
  }
  if (eng[j].virtual && e === s) continue;
  plan.push({ c: eng[j].c, v: eng[j].v, words: ws.join(' '), src, ...(eng[j].virtual ? { prologue: true } : {}) });
  if (e === s) gaps.push(`${eng[j].c}:${eng[j].v}`);
  if (j < 40 || j % 50 === 0) rep.push(`${eng[j].c}:${eng[j].v}\t${src.map(x => `${x.c}:${x.v}.${x.from}-${x.to}`).join(' ')}\n   EN ${eng[j].e.slice(0, 140)}\n   HE ${W.slice(s, Math.min(e, s + 22)).map(h => h.t || h.w).join(' ')}`);
}
// before writing: every word once, in order
const flat = plan.flatMap(p => p.words ? p.words.split(' ') : []);
const orig = heb.map(h => h.w);
if (flat.join(' ') !== orig.join(' ')) { console.error('INTERNAL: the plan does not hold the Hebrew words in order'); process.exit(3); }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, `${data.canon}.plan.json`), JSON.stringify({ canon: data.canon, made: new Date().toISOString(), hebWords: N, engVerses: M, gaps, verses: plan }));
const head = `canon ${data.canon}: ${N} Hebrew words -> ${M} English verses; ${(100 * matched / N).toFixed(1)}% of words matched by meaning; ${gaps.length} English verses with no Hebrew${gaps.length ? ' (' + gaps.slice(0, 30).join(', ') + (gaps.length > 30 ? ' …' : '') + ')' : ''}`;
fs.writeFileSync(path.join(OUT, `${data.canon}.report.txt`), head + '\n\n' + rep.join('\n') + '\n');
console.log(head);

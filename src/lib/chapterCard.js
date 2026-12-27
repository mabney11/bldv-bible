/**
 * chapterCard — a whole chapter (or any set of verses) as ONE large picture, sharp enough to zoom into
 * (fieldy, 2026-12-13: "the ability to get a chapter as an image, high enough quality that it can be
 * zoomed in to see the details ... an image of Ezekiel 23 that is possible to be read even if the reader
 * must zoom in"). Drawn on a <canvas>, the verse card's look (lib/verseCard.js): gold book name, the big
 * chapter number, each verse on its own line with its number, roots in gold, BLDBIBLE.COM and 𐤀𐤕 at
 * the foot; the common-English mirror carries its cross-reference notice.
 *
 * sections: [{ title, verses: [{ verse, text }] }] — one section = a chapter; several = a collection.
 */
import { verseRuns, CARD_THEMES, spaced, fitTitle, TEXT_WEIGHT, ROOT_WEIGHT } from './verseCard.js';

export const SHEET_THEMES = {
  ...CARD_THEMES,
  white: { ...CARD_THEMES.parchment, bg: '#ffffff', glowTop: 'rgba(0,0,0,0)', glowBottom: 'rgba(0,0,0,0)', ink: '#1d1812', root: '#8a5d14', accent: '#8a5d14' },
};
export const SHEET_LAYOUTS = [
  { id: 1, label: 'Tall', note: 'one column' },
  { id: 2, label: 'Page', note: 'two columns' },
  { id: 3, label: 'Poster', note: 'three columns' },
];
export const SHEET_SHARPNESS = [
  { id: 1, label: 'Standard' },
  { id: 1.5, label: 'Sharp' },
  { id: 2, label: 'Sharpest' },
];
// browsers refuse a canvas bigger than this (Chrome: 32,767 px a side, ~268M px in all; Safari less)
const MAX_SIDE = 32000, MAX_AREA = 120e6;

const fontFor = (p, px, family) =>
  p.vnum ? `700 ${Math.round(px * 0.62)}px ${family}`
  : p.paleo ? `400 ${px}px 'BLD Paleo', ${family}`
  : `${p.root ? ROOT_WEIGHT : TEXT_WEIGHT} ${px}px ${family}`;

function words(runs) {
  const out = [];
  let cur = [];
  for (const r of runs) {
    for (const part of r.text.split(/( )/)) {
      if (part === ' ') { if (cur.length) { out.push(cur); cur = []; } continue; }
      if (part) cur.push({ text: part.replace(/\u2060/g, ''), root: r.root, paleo: r.paleo });
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

// every verse -> lines of the column width; a section title -> its own line
function layoutAll(ctx, o, colW, px) {
  const LH = px * 1.56;
  const space = (() => { ctx.font = `${TEXT_WEIGHT} ${px}px ${o.family}`; return ctx.measureText(' ').width; })();
  const items = [];   // {kind:'title'|'line'|'gap', h, ...}
  o.sections.forEach((s, si) => {
    if (o.sections.length > 1 || o.showTitles) {
      if (si) items.push({ kind: 'gap', h: px * 1.1 });
      items.push({ kind: 'title', text: s.title, h: px * 2.1 });
    }
    for (const v of s.verses) {
      const ws = words(verseRuns(v.text, o.glossMode));
      if (v.verse != null) ws.unshift([{ text: String(v.verse), vnum: true }]);
      let line = [], lineW = 0;
      for (const w of ws) {
        const pieces = w.map(p => { ctx.font = fontFor(p, px, o.family); return { ...p, w: ctx.measureText(p.text).width }; });
        const ww = pieces.reduce((a, p) => a + p.w, 0) + (w[0].vnum ? px * 0.1 : 0);
        if (line.length && lineW + space + ww > colW) { items.push({ kind: 'line', words: line, h: LH, space }); line = []; lineW = 0; }
        line.push({ pieces, w: ww });
        lineW += (line.length > 1 ? space : 0) + ww;
      }
      if (line.length) items.push({ kind: 'line', words: line, h: LH, space, last: true });
      items.push({ kind: 'gap', h: px * 0.32 });
    }
  });
  return items;
}

// the mirror's notice, wrapped to the sheet's width (never squeezed)
function wrapLines(ctx, text, font, maxW) {
  ctx.font = font;
  const out = [];
  let line = '';
  for (const w of String(text || '').split(/\s+/)) {
    const t = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function split(items, cols) {
  const total = items.reduce((a, it) => a + it.h, 0);
  const target = total / cols;
  const out = [[]];
  let acc = 0;
  for (const it of items) {
    const col = out[out.length - 1];
    if (out.length < cols && acc + it.h / 2 > target * out.length && it.kind !== 'gap' && col.length) out.push([]);
    out[out.length - 1].push(it);
    acc += it.h;
  }
  for (const c of out) while (c.length && c[0].kind === 'gap') c.shift();
  return out;
}

/**
 * measure (no drawing): returns { W, H, scale } the sheet would have — the dialog shows the size and
 * lowers the sharpness itself if the browser could not hold the picture.
 */
export function drawChapterSheet(canvas, o, { measureOnly = false } = {}) {
  const th = SHEET_THEMES[o.theme] || SHEET_THEMES.night;
  const cols = Math.max(1, Math.min(3, o.columns || 1));
  let scale = o.scale || 1.5;
  const probe = document.createElement('canvas').getContext('2d');

  let W, H, items, columns, u;
  for (let tries = 0; tries < 8; tries++) {
    u = scale;
    const px = 34 * u, colW = 1500 * u, gapX = 110 * u, pad = 150 * u;
    items = layoutAll(probe, o, colW, px);
    columns = split(items, cols);
    const bodyH = Math.max(...columns.map(c => c.reduce((a, it) => a + it.h, 0)));
    const noteLines = o.edition === 'mirror'
      ? wrapLines(probe, o.notice, `400 ${30 * u * 0.9}px ${o.family}`, colW * cols + gapX * (cols - 1)).length : 0;
    const headH = (o.heading ? (o.heading.title ? 520 : 420) : 160) * u + (o.edition === 'mirror' ? (110 + noteLines * 44) * u : 0);
    const footH = 330 * u + (o.sourcesLine ? 50 * u : 0);
    W = Math.round(pad * 2 + colW * cols + gapX * (cols - 1));
    H = Math.round(headH + bodyH + footH);
    if (W <= MAX_SIDE && H <= MAX_SIDE && W * H <= MAX_AREA) break;
    scale = Math.max(0.5, scale * Math.min(0.9, Math.sqrt(MAX_AREA / (W * H)), MAX_SIDE / Math.max(W, H)));
  }
  if (measureOnly) return { W, H, scale };

  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  const px = 34 * u, colW = 1500 * u, gapX = 110 * u, pad = 150 * u;

  ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(W / 2, -H * 0.02, 0, W / 2, -H * 0.02, Math.max(W, 1600 * u));
  g.addColorStop(0, th.glowTop); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // frame
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
  ctx.lineWidth = 7 * u; ctx.strokeStyle = th.frame; rr(40 * u, 40 * u, W - 80 * u, H - 80 * u, 30 * u); ctx.stroke();
  ctx.lineWidth = Math.max(1, 1.8 * u); ctx.strokeStyle = th.frameFine; rr(58 * u, 58 * u, W - 116 * u, H - 116 * u, 20 * u); ctx.stroke();

  // head
  let y = pad;
  if (o.heading) {
    const bp = 56 * u;
    const title = fitTitle(ctx, String(o.heading.book || '').toUpperCase(), { px: bp, family: o.family, maxW: W - pad * 2, oneLine: true });
    ctx.fillStyle = th.accent; ctx.font = `400 ${title.px}px ${o.family}`;
    y += bp;
    spaced(ctx, title.lines[0], W / 2, y, title.tracking, 'center');
    if (o.heading.number != null) {
      const np = 210 * u;
      ctx.fillStyle = th.ink; ctx.font = `400 ${np}px ${o.family}`; ctx.textAlign = 'center';
      y += np * 1.0; ctx.fillText(String(o.heading.number), W / 2, y);
      ctx.textAlign = 'left';
    }
    if (o.heading.title) {
      const tp = 46 * u;
      ctx.fillStyle = th.soft; ctx.font = `italic 400 ${tp}px ${o.family}`; ctx.textAlign = 'center';
      y += tp * 1.8; ctx.fillText(o.heading.title, W / 2, y, W - pad * 2);
      ctx.textAlign = 'left';
    }
    y += 50 * u;
  }
  if (o.edition === 'mirror') {
    const mp = 30 * u;
    ctx.fillStyle = th.accent; ctx.font = `700 ${mp}px ${o.family}`;
    y += mp; spaced(ctx, 'COMMON ENGLISH · CROSS-REFERENCE', W / 2, y, mp * 0.22, 'center');
    const nf = `400 ${mp * 0.9}px ${o.family}`;
    const lines = wrapLines(ctx, o.notice, nf, W - pad * 2);
    ctx.fillStyle = th.soft; ctx.font = nf; ctx.textAlign = 'center';
    y += mp * 0.3;
    for (const l of lines) { y += 44 * u; ctx.fillText(l, W / 2, y); }
    ctx.textAlign = 'left';
    y += 60 * u;
  }
  ctx.fillStyle = th.rule; ctx.fillRect(pad, y, W - pad * 2, Math.max(1, 2 * u));
  y += 70 * u;

  // body
  const top = y;
  columns.forEach((col, ci) => {
    const x0 = pad + ci * (colW + gapX);
    let ly = top;
    for (const it of col) {
      if (it.kind === 'gap') { ly += it.h; continue; }
      if (it.kind === 'title') {
        ctx.fillStyle = th.accent; ctx.font = `700 ${px * 1.15}px ${o.family}`;
        ctx.fillText(it.text, x0, ly + px * 1.45);
        ly += it.h; continue;
      }
      let lx = x0;
      const base = ly + px * 1.12;
      it.words.forEach((w, i) => {
        if (i) lx += it.space;
        for (const p of w.pieces) {
          ctx.font = fontFor(p, px, o.family);
          ctx.fillStyle = p.vnum ? th.accent : p.root ? th.root : th.ink;
          ctx.fillText(p.text, lx, p.vnum ? base - px * 0.34 : base);
          lx += p.w;
        }
        if (w.pieces[0]?.vnum) lx += px * 0.1;
      });
      ly += it.h;
    }
  });

  // foot
  const mp = 40 * u;
  let fy = H - pad - (o.sourcesLine ? 50 * u : 0);
  const ruleY = fy - mp - 46 * u;
  ctx.fillStyle = th.rule; ctx.fillRect(pad, ruleY, W - pad * 2, Math.max(1, 2 * u));
  ctx.fillStyle = th.accent; ctx.font = `700 ${mp}px ${o.family}`;
  spaced(ctx, 'BLDBIBLE.COM', W / 2, fy, mp * 0.26, 'center');
  if (o.sourcesLine) {
    ctx.fillStyle = th.faint; ctx.font = `400 ${24 * u}px ${o.family}`; ctx.textAlign = 'center';
    ctx.fillText(o.sourcesLine, W / 2, fy + 50 * u, W - pad * 2); ctx.textAlign = 'left';
  }
  ctx.save();
  ctx.fillStyle = th.accent; ctx.font = `400 ${46 * u}px 'BLD Paleo', 'Noto Sans Phoenician', serif`;
  ctx.direction = 'rtl'; ctx.textAlign = 'right';
  ctx.fillText('𐤀𐤕', W - 84 * u, H - 80 * u);
  ctx.restore();
  return { W, H, scale: u };
}

export function sheetFileName(title, edition) {
  const slug = String(title || 'passage').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug}-${edition === 'mirror' ? 'common-english' : 'bld'}-bldbible.png`;
}

// src/components/WordBlock.jsx
import { useMemo } from "react";

// src/lib/paleoGlyphs.js
var LS_DESKTOP = "paleo_glyphs_desktop";
var LS_MOBILE = "paleo_glyphs_mobile";
var LS_CFG = "paleo_glyph_config";
var LS_MODE = "paleo_render_mode";
var _mode = (() => {
  try {
    const s = localStorage.getItem(LS_MODE);
    if (s === "desktop" || s === "mobile") return s;
  } catch (e) {
  }
  const d = typeof window !== "undefined" && window.innerWidth <= 768 ? "mobile" : "desktop";
  try {
    localStorage.setItem(LS_MODE, d);
  } catch (e) {
  }
  return d;
})();
var SERVER_CFG = {
  desktop: { custom: 0, unicode: 0, chars: {} },
  mobile: { custom: 0, unicode: 0, chars: {} }
};
var _cfg = {
  desktop: JSON.parse(JSON.stringify(SERVER_CFG.desktop)),
  mobile: JSON.parse(JSON.stringify(SERVER_CFG.mobile))
};
function loadCfg() {
  try {
    const raw = localStorage.getItem(LS_CFG);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (p.desktop) _cfg.desktop = Object.assign({ custom: 0, unicode: 0, chars: {} }, p.desktop);
    if (p.mobile) _cfg.mobile = Object.assign({ custom: 0, unicode: 0, chars: {} }, p.mobile);
  } catch (e) {
  }
}
function applyCss() {
  if (typeof document === "undefined") return;
  const c = _mode === "mobile" ? _cfg.mobile : _cfg.desktop;
  document.documentElement.style.setProperty("--pg-gap-custom", c.custom + "px");
  document.documentElement.style.setProperty("--pg-gap-unicode", c.unicode + "px");
}
var EMPTY_STORE = () => ({
  "\u{10900}": "",
  "\u{10901}": "",
  "\u{10902}": "",
  "\u{10903}": "",
  "\u{10904}": "",
  "\u{10905}": "",
  "\u{10906}": "",
  "\u{10907}": "",
  "\u{10908}": "",
  "\u{10909}": "",
  "\u{1090A}": "",
  "\u{1090B}": "",
  "\u{1090C}": "",
  "\u{1090D}": "",
  "\u{1090E}": "",
  "\u{1090F}": "",
  "\u{10910}": "",
  "\u{10911}": "",
  "\u{10912}": "",
  "\u{10913}": "",
  "\u{10914}": "",
  "\u{10915}": ""
});
var SG_DESKTOP = EMPTY_STORE();
var SG_MOBILE = EMPTY_STORE();
var UG_DESKTOP = {};
var UG_MOBILE = {};
function loadUG() {
  const load = (key, store) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const p = JSON.parse(raw);
      Object.keys(p).forEach((ch) => {
        store[ch] = p[ch].map((s) => {
          const a = s.pts.slice();
          a._sw = s.sw;
          return a;
        });
      });
    } catch (e) {
    }
  };
  load(LS_DESKTOP, UG_DESKTOP);
  load(LS_MOBILE, UG_MOBILE);
}
loadUG();
loadCfg();
if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyCss);
  } else {
    applyCss();
  }
}

// src/hooks/usePaleoMode.js
import { useState, useEffect, useCallback } from "react";

// src/components/WordBlock.jsx
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var SUFFIX_PREFIXES = ["nme-", "prs-", "vbe-", "uvf-", "mod-suff-unk"];
var PREFIX_FULL = [
  "mod-conj",
  "mod-prep",
  "mod-art",
  "mod-nega",
  "mod-advb",
  "mod-intj",
  "mod-inrg",
  "mod-prde",
  "mod-prps",
  "mod-prin",
  "mod-nmpr",
  "mod-pref-unk",
  "mod-cstr"
];
var PREFIX_STARTS = ["pfm-", "vbs-"];
var PALEO_ONLY_RE = /^[\u{10900}-\u{1091F}\s]+$/u;
var isPlaceholderGloss = (comp, clean) => comp.gloss_src === "none" || !!clean && PALEO_ONLY_RE.test(clean);
var divineCss = (comp) => comp && comp.divine ? `${comp.css} divine-title` : comp ? comp.css : "";
var isSuffix = (css) => SUFFIX_PREFIXES.some((p) => css && css.startsWith(p));
var isPrefix = (css) => css && PREFIX_FULL.includes(css) || PREFIX_STARTS.some((p) => css && css.startsWith(p));
function computeWordParts(wordObj, opts = {}) {
  const includeMarks = !!opts.includeMarks;
  const out = {
    purePaleo: "",
    compDescs: [],
    transliterations: [],
    rootTrans: [],
    modTrans: [],
    // A trailing mark (maqaf, sof-pasuq, paseq …) is pulled out of compDescs
    // entirely and reported here instead of staying in the glyph row. Two
    // reasons: (1) a trailing maqaf joins this word to a SEPARATE next
    // WordBlock, so it belongs visually BETWEEN the two, not glued onto this
    // one; (2) ANY trailing mark left inline unbalances .paleo's own content
    // width against the (mark-free) translit/gloss row below it — .word-block
    // centers .paleo as a whole against that row, so a mark hanging off one
    // side drags the real letters off-center from their own gloss (confirmed
    // on Genesis 1:9's Kan, whose trailing sof-pasuq was doing exactly this).
    // { paleo, isMaqaf } — isMaqaf picks the divider-between-words styling;
    // anything else gets the quieter trailing-punctuation styling.
    trailingMark: null
  };
  let prefixIdx = 0, suffixIdx = 0, rootSeen = false;
  const comps = wordObj.components && wordObj.components.length ? wordObj.components : wordObj.word_raw ? [{ paleo: wordObj.word_raw, css: "root", token_ordinal: wordObj.token_ordinal }] : [];
  const hasRootComp = comps.some((c) => c && c.css === "root");
  out.hasRootComp = hasRootComp;
  const isSoloComp = comps.filter((c) => c && !c.isMark).length === 1;
  comps.forEach((comp) => {
    if (comp.isMark) {
      out.trailingMark = { paleo: comp.paleo, isMaqaf: !!comp.isMaqaf };
      if (includeMarks) {
        const ordinal2 = comp.token_ordinal != null ? comp.token_ordinal : wordObj.token_ordinal;
        out.compDescs.push({ css: "mark", paleo: comp.paleo, altAttr: null, ordinal: ordinal2 });
        out.transliterations.push({ css: "mark", text: (comp.isMaqaf ? "" : " ") + comp.paleo });
      }
      return;
    }
    out.purePaleo += comp.paleo;
    let altIdx = 0;
    if (isPrefix(comp.css) && !rootSeen) altIdx = prefixIdx++;
    else if (isSuffix(comp.css)) altIdx = suffixIdx++;
    else rootSeen = true;
    const altAttr = altIdx % 2 === 1 ? "1" : null;
    const ordinal = comp.token_ordinal != null ? comp.token_ordinal : wordObj.token_ordinal;
    out.compDescs.push({ css: divineCss(comp), paleo: comp.paleo, altAttr, ordinal });
    out.transliterations.push({ css: divineCss(comp), text: comp.translit || "", altAttr });
    const clean = (comp.translation || "").replace(/[\[\]]/g, "");
    const isModWithLetters = !!comp.paleo && comp.css !== "root" && comp.css !== "mod-nmpr" && !isSoloComp;
    const suppress = !(isModWithLetters && clean) && (!clean || clean.toLowerCase() === (comp.translit || "").toLowerCase()) && !isPlaceholderGloss(comp, clean);
    const headsBlock = comp.css === "root" || !hasRootComp && (comp.css === "mod-nmpr" || isSoloComp);
    if (headsBlock && !out.headRaw) {
      out.headRaw = { paleo: comp.paleo, translit: comp.translit || "" };
    }
    if (!suppress) {
      if (headsBlock) {
        let lemmaPrefixHtml = "";
        if (comp.trueRoot) {
          const rs = 'font-style:normal;font-family:"BLD Paleo","Segoe UI Historic",sans-serif;unicode-bidi:embed;';
          lemmaPrefixHtml = `<span style="color:#888;font-size:.9em;font-style:italic">${comp.lemmaTranslit} (<span dir="rtl" style="${rs}">${comp.trueRoot}</span>) &rarr; </span>`;
        } else if (comp.lemmaTranslit && comp.lemmaTranslit.toLowerCase() !== (comp.translit || "").toLowerCase()) {
          lemmaPrefixHtml = `<span style="color:#888;font-size:.9em;font-style:italic">${comp.lemmaTranslit} &rarr; </span>`;
        }
        out.rootTrans.push({ lemmaPrefixHtml, clean, paleo: comp.paleo, trueRoot: comp.true_root || null, translit: comp.translit || "" });
      } else {
        out.modTrans.push({ css: comp.css, clean, altAttr, paleo: comp.paleo });
      }
    }
  });
  return out;
}

// src/lib/verseLines.js
var PALEO_LETTER_RE = /[\u{10900}-\u{1091F}]/u;
var SOF_OR_PASEQ_RE = /^\s*[׃׀]\s*$/;
var MAQAF = "\u05BE";
function hebrewLineWords(words) {
  return (words || []).map((w2) => {
    const p = computeWordParts(w2, { includeMarks: true });
    const parts = p.transliterations.filter((t) => t && t.text && !SOF_OR_PASEQ_RE.test(t.text)).map((t) => t.text.trim() === MAQAF ? { css: "maqaf", alt: false, text: "\u2013" } : { css: t.css || "", alt: t.altAttr === "1", text: t.text });
    return parts.length ? { before: w2.punctBefore || "", parts, after: w2.punctAfter || "" } : null;
  }).filter(Boolean);
}
function paleoLineWords(words) {
  const list = words || [];
  const hasSof = list.some((w2) => (w2.components || []).some((c) => (c?.paleo || "").includes("\u05C3")));
  const out = list.map((w2) => {
    const parts = computeWordParts(w2, { includeMarks: true });
    const glyphs = parts.compDescs.map((c) => {
      const paleo = String(c.paleo || "");
      return { css: c.css || "", alt: c.altAttr === "1", paleo, isMark: !PALEO_LETTER_RE.test(paleo), maqaf: paleo.trim() === MAQAF };
    });
    return glyphs.length ? { glyphs, mark: "" } : null;
  }).filter(Boolean);
  if (out.length && !hasSof) {
    const last = out[out.length - 1];
    out[out.length - 1] = { ...last, mark: (last.mark || "") + "\u05C3" };
  }
  return out;
}
function hebrewLineText(lineWords) {
  return lineWords.map((w2) => `${w2.before}${w2.parts.map((p) => p.css === "maqaf" ? "-" : p.text).join("")}${w2.after}`).join(" ");
}

// ../../../../tmp/t.mjs
var w = { components: [
  { paleo: "\u{1090A}\u{10909}", css: "root", translit: "Kay", token_ordinal: 1 },
  { paleo: "\u05BE", css: "mark", isMark: true, isMaqaf: true, token_ordinal: 2 },
  { paleo: "\u{1090A}\u{10904}", css: "root", translit: "Kah", token_ordinal: 3 }
], token_ordinal: 1 };
var h = hebrewLineWords([w]);
console.log(JSON.stringify(h), "|", hebrewLineText(h));
console.log(JSON.stringify(paleoLineWords([w])));

// modifier-labels.cjs — HIS WORDING FOR EVERY MODIFICATION (fieldy 2026-12-24: "in Translation Studio, i want the ability to see and
// modify all potential modifications that my server may bake in ... I should be able to change the yod prefix from 'He/It', or any
// other modification such as the hey (causing) or (emphatic)"). ONE copy of the rule, used by:
//   server.js            every word block it sends (/api/tokens, the Root / Surface verses) + /api/admin/modifiers
//   modform-lib.mjs      chipLabel(): the same modification inside a machine verse's gloss ("[he/it] came to pass")
//   build-modifier-inventory.mjs   the list the window shows (modifier-inventory.json, baked)
// His words live in lexicon/modifier-labels.json: { "<key>": "his label" }. No entry = the baked label. The surface index is never
// changed: the baked label stays the key, so a reset always has something to go back to.
// key = "css|label" without brackets ("pfm-3ms|He/it", "vbs-hif|Causing"); a letter that stands for a word (𐤅 and, 𐤄 the, 𐤁 in …)
//       is keyed by its letter ("mod-prep|𐤁") because its label also follows his lexicon.
// src/lib/modifierKey.js mirrors keyOf / worded for the browser — keep the two alike.
'use strict';
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, 'lexicon', 'modifier-labels.json');
const PALEO = /[\u{10900}-\u{1091F}]/u;
const bare = s => String(s || '').trim().replace(/^\[|\]$/g, '').trim();
/** The modification a chip is, or '' when it is no modification (a root, a name, a whole particle word, an unlabelled letter). */
function keyOf(c) {
  const css = (c && c.css) || '', p = (c && c.paleo) || '', label = bare(c && (c.mod_from || c.translation));
  if (/^mod-(conj|art|prep|inrg)$/.test(css)) {
    if ([...p].length !== 1 || !PALEO.test(p)) return '';           // 𐤏𐤌, 𐤊𐤉, 𐤀𐤌 … are words: his lexicon / homographs gloss them
    return label.toLowerCase() === 'vowel letter' ? `${css}|${label}` : `${css}|${p}`;
  }
  if (!/^(pfm|vbs|prs|nme|vbe|uvf)-|^mod-(dbl|nom|suff-unk)$/.test(css) || css === 'nme-own') return '';
  if (!label || label.startsWith('?') || PALEO.test(label)) return '';
  if (css === 'mod-suff-unk' && label.toLowerCase() === String(c.translit || '').toLowerCase()) return '';   // an unread tail shows its own sound, no meaning
  return `${css}|${label}`;
}
/** His label written the way the baked one was: "[Causing]" -> "[Making]", "And" -> "Then". */
const worded = (his, from) => /^\s*\[/.test(from || '') ? `[${his}]` : his;
let _cache = null, _stamp = -1;
function labels() {
  let m = 0; try { m = fs.statSync(FILE).mtimeMs; } catch { /* no file: no changes of his */ }
  if (_cache && m === _stamp) return _cache;
  let o = {};
  if (m) { try { o = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { if (_cache) return _cache; } }   // caught mid-save: keep the last good copy
  _stamp = m;
  _cache = Object.fromEntries(Object.entries(o).filter(([k, v]) => !k.startsWith('_') && typeof v === 'string' && v.trim()));
  return _cache;
}
/** Put his wording on a block's chips. `mod_from` keeps the baked label (the window and a second pass need it). */
function relabel(comps, L = labels()) {
  for (const c of comps || []) {
    const his = L[keyOf(c)];
    if (his) { if (!c.mod_from) c.mod_from = c.translation; c.translation = worded(his, c.mod_from); }
    else if (c && c.mod_from) { c.translation = c.mod_from; delete c.mod_from; }
  }
}
/** null = fine, else why a label cannot be used. (Round brackets are fine on a chip; the reading text drops them, modform-lib chipLabel.) */
function problem(text) {
  const t = String(text || '').trim();
  if (!t) return 'empty';
  if (t.length > 40) return 'longer than 40 characters';
  if (/[[\]|<>]/.test(t)) return 'the signs [ ] | < > cannot be used';
  if (/[\u0591-\u05F4\uFB1D-\uFB4F]/.test(t)) return 'square Hebrew script cannot be used';
  return null;
}
module.exports = { FILE, keyOf, worded, labels, relabel, problem, bare };

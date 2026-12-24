// The browser's half of server/modifier-labels.cjs (keyOf / worded) — keep the two alike. Used by Translation Studio's Modifiers window
// to know which modifications the open verse carries, and to show a saved wording on it at once.
const PALEO = /[\u{10900}-\u{1091F}]/u;
const bare = s => String(s || '').trim().replace(/^\[|\]$/g, '').trim();
export function modifierKey(c) {
  const css = c?.css || '', p = c?.paleo || '', label = bare(c?.mod_from || c?.translation);
  if (/^mod-(conj|art|prep|inrg)$/.test(css)) {
    if ([...p].length !== 1 || !PALEO.test(p)) return '';
    return label.toLowerCase() === 'vowel letter' ? `${css}|${label}` : `${css}|${p}`;
  }
  if (!/^(pfm|vbs|prs|nme|vbe|uvf)-|^mod-(dbl|nom|suff-unk)$/.test(css) || css === 'nme-own') return '';
  if (!label || label.startsWith('?') || PALEO.test(label)) return '';
  if (css === 'mod-suff-unk' && label.toLowerCase() === String(c.translit || '').toLowerCase()) return '';
  return `${css}|${label}`;
}
/** The blocks with his wording on their chips (new objects; the originals are left alone). */
export function relabelBlocks(blocks, labels) {
  return (blocks || []).map(b => !b?.components ? b : { ...b, components: b.components.map(c => {
    const his = labels[modifierKey(c)], from = c.mod_from || c.translation;
    if (his) return { ...c, mod_from: from, translation: /^\s*\[/.test(from || '') ? `[${his}]` : his };
    if (!c.mod_from) return c;
    const { mod_from, ...rest } = c;
    return { ...rest, translation: mod_from };
  }) });
}

// One look for "close" and one for "remove" everywhere (fieldy, 2026-12-10: "I want clear differentiators for 'close'
// vs 'remove' — lets not use a 'x' but a red minus for removing and close dialogues have '𐤎𐤂𐤓 (close)'").
// Styles: styles/close-remove.css (global). A close button also takes className "x-close-btn"; a remove button "x-remove-btn".
export function CloseLabel() {
  return (
    <span className="x-close">
      <span className="x-close-paleo" dir="rtl" lang="phn">𐤎𐤂𐤓</span> <span className="x-close-en">(close)</span>
    </span>
  );
}
export function RemoveMark({ label }) {
  return (
    <span className="x-remove">
      <span className="x-remove-mark" aria-hidden="true">−</span>{label ? <span className="x-remove-label">{label}</span> : null}
    </span>
  );
}

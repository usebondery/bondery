/**
 * Opens the on-screen keyboard during a tap, before the real field exists.
 *
 * iOS shows the keyboard only for a focus inside the tap itself. The command palette mounts its
 * field after the tap, so a focus on that field alone leaves the keyboard closed. A short-lived
 * field takes the focus first. The keyboard stays open when the palette moves the focus to its
 * own field, and the short-lived field removes itself.
 *
 * Call it directly in the click handler, just before the palette opens.
 */
export function openPhoneKeyboard() {
  const field = document.createElement("input");
  field.tabIndex = -1;
  field.setAttribute("aria-hidden", "true");
  Object.assign(field.style, {
    // iOS zooms the page when a focused field has text below 16px.
    fontSize: "16px",
    insetBlockStart: "0",
    insetInlineStart: "0",
    opacity: "0",
    pointerEvents: "none",
    position: "fixed",
  });
  field.addEventListener("blur", () => field.remove(), { once: true });
  document.body.append(field);
  field.focus({ preventScroll: true });
}

const PEOPLE = ["first", "second", "third"];

/**
 * Bondery and a phone with a dot that travels between them, both ways. It has the nodes and the
 * line of `ExtensionLinkedInAnimation`. The contact that changed turns purple on the phone.
 *
 * `step`: `rest`, `fromPhone`, `toPhone`, or `live` for the loop.
 */
export function syncVisual(step = "rest") {
  const rows = PEOPLE.map((name) => `<span data-person="${name}"><i></i><b></b></span>`);
  return `<div class="carddav-visual" data-step="${step}">
    <span class="carddav-node"><i></i></span>
    <span class="carddav-line"><i></i></span>
    <span class="carddav-phone">${rows.join("")}</span>
  </div>`;
}

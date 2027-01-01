/** Map pins for imported addresses: saved first, pinned in the background, the misses on Fix & merge. */
const title = "Map pins for imported addresses";
const status = "built";
const scenes = new URL("./address-pins/scenes.tsx", import.meta.url);

/** The frames of this board: each one shows a scene of `scenes.tsx`. */
function framesOf(kit) {
  const shot = (scene, heading) => kit.capture("address-pins", scene, heading);
  const phone = (scene, heading, note, options = {}) =>
    kit.phone({ note, title: heading, ...options }, shot(scene, heading));
  return {
    desktop: (scene, heading, note) => kit.desktop({ note, title: heading }, shot(scene, heading)),
    detail: (scene, heading, note, options = {}) =>
      phone(scene, heading, note, { isFit: true, ...options }),
    onMap: (scene, heading, note) =>
      kit.phone(
        { isFit: true, note, title: heading },
        shot(scene, heading),
        kit.image("person-facts/map-phone.png", "Map of London with two pins"),
      ),
    phone,
  };
}

function importEnds(kit, { phone }) {
  return kit.section(
    "1. The import ends, and nobody waits for the map",
    "Every address is saved as the file has it. The pins come after that.",
    kit.row(
      phone("imported", "Imported", "One line says what still happens."),
      phone(
        "imported-no-map",
        "No map service",
        "Self-hosted without a Mapy key, or no addresses in the file: no line and no card.",
      ),
      phone("working-phone", "Back in the app", "The card is at the bottom, above the list."),
    ),
  );
}

function cornerCard(kit, { desktop, detail }) {
  return kit.section(
    "2. The card in the corner",
    "The card of LinkedIn enrichment, in green. It has no close button while the work runs.",
    desktop(
      "desk-working",
      "Working",
      "The numbers come from the server, so a reload or another device shows the same.",
    ),
    kit.row(
      detail("working", "Working", "No close button."),
      detail("waiting", "Service down", "Nothing runs now, so it can be closed."),
      detail(
        "all-found",
        "All found",
        "Closes by itself after 10 seconds, and a line shows the time.",
      ),
      detail(
        "some-missing",
        "Some not found",
        "Closes by itself too. Fix & merge and the map keep the list.",
      ),
      detail("both-jobs", "Together with LinkedIn", "Blue and green keep the two jobs apart."),
      detail("working-dark", "Dark", "", { theme: "dark" }),
    ),
  );
}

function review(kit, { desktop, phone }) {
  return kit.section(
    "3. Not found: green cards on Fix & merge",
    "Blue is LinkedIn, yellow is duplicates, green is the map. Duplicates stay first.",
    desktop(
      "desk-fix",
      "Fix & merge",
      "Keep as is moves the card to Hidden, where it can be restored. The address stays.",
    ),
    kit.row(
      phone("fix-phone", "Phone", "The same card layout as a duplicate."),
      phone("fix-narrow", "320px", "Both buttons fit.", { height: 620, width: 320 }),
      phone("find", "Find it", "The address field of the app. The saved text stays."),
      phone("fix-dark", "Dark", "", { theme: "dark" }),
    ),
  );
}

function elsewhere(kit, { detail, onMap }) {
  return kit.section(
    "4. The map and the person",
    "A card above the map says why somebody is not there yet. The person page stays calm.",
    kit.row(
      onMap("map-working", "Map, still working", "Goes away when the work is done."),
      onMap("map-missing", "Map, some not found", "Opens Fix & merge."),
      detail("person", "Person", "Waiting or not found: an address like any other. No badge."),
    ),
  );
}

function render(kit) {
  const frames = framesOf(kit);
  return [importEnds, cornerCard, review, elsewhere].map((part) => part(kit, frames));
}

export { render, scenes, status, title };

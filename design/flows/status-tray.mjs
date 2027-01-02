/** Every card that can show in the bottom-right corner of the web app. */
const title = "Cards in the bottom-right corner";
const status = "built";
const scenes = new URL("./status-tray/scenes.tsx", import.meta.url);

const WIDTH = 480;

function render(kit) {
  const card = (scene, heading, note) =>
    kit.phone(
      { isFit: true, note, title: heading, width: WIDTH },
      kit.capture("status-tray", scene, heading),
    );
  return [
    kit.section(
      "1. Map pins",
      "Green while it works, gray while the map service is down.",
      kit.row(
        card("pins-working", "Working", "No close button."),
        card("pins-delayed", "Map service is down", "Can be closed."),
        card("pins-all-found", "Done, all found", "Closes after 10 seconds."),
        card("pins-some-missing", "Done, some not found", "Closes after 10 seconds."),
        card("pins-none-found", "Done, none found", "Closes after 10 seconds."),
        card("pins-working-dark", "Working, dark", ""),
      ),
    ),
    kit.section(
      "2. LinkedIn",
      "Blue. Needs the Chrome extension.",
      kit.row(
        card("linkedin-working", "Working", "No close button."),
        card(
          "linkedin-stopped",
          "Paused",
          "After Pause, or a reload in the middle of the work. The bar gets narrower.",
        ),
      ),
    ),
    kit.section(
      "3. Chrome extension, and two at once",
      "The corner shows two cards at most. The others wait.",
      kit.row(
        card("update", "Extension is out of date", "Stays until the extension is updated."),
        card("two", "Two jobs", "The colors keep them apart."),
      ),
    ),
  ];
}

export { render, scenes, status, title };

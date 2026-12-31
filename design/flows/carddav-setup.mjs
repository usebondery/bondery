/** The first page of "Add device" in Settings: what CardDAV sync does, before the setup starts. */
import { drawVisual } from "./carddav-setup/visual.mjs";

const title = "CardDAV setup: the first page";
const status = "proposed";

const MODAL_TITLE = "Connect a device";
const WARNING = "If you delete a Bondery contact on your phone, it is deleted in Bondery too.";
const VARIANTS = {
  A: {
    heading: "Your contacts, on your phone too",
    name: "A. The line",
    note: "Shows how it works. Closest to the extension dialog.",
    text: "Change a number in one place, and the other follows. Your notes stay in Bondery.",
  },
  B: {
    heading: "One contact, two places",
    name: "B. The contact",
    note: "Shows what syncs, with one real contact.",
    text: "Change a number in one place, and the other follows. Your notes stay in Bondery.",
  },
  C: {
    heading: "Know who is calling",
    name: "C. The call",
    note: "Shows why you want it.",
    text: "Your Bondery contacts join your phone’s address book. Changes sync both ways.",
  },
  D: {
    heading: "Bondery in your contacts app",
    name: "D. The apps",
    note: "Shows that it works with the app you have.",
    text: "Changes sync both ways. Android connects through the DAVx⁵ app.",
  },
  E: {
    heading: "See names, not numbers",
    text: "Changes sync both ways. Android connects through the DAVx⁵ app.",
  },
};
const EARLIER = ["D", "A", "B", "C"];
const STEPS = [
  ["apps", "1. The apps", "Bondery works with the app you have."],
  ["sync", "2. The sync", "Your people land on the phone."],
  ["number", "3. A call", "First only a number, as today."],
  [
    "call",
    "4. The name",
    "Then Bondery’s contact gives it a name. Also the still picture for reduced motion.",
  ],
  ["message", "5. A message", "The same name in a chat."],
];

function message(variant) {
  const { heading, text } = VARIANTS[variant];
  return `<div class="carddav-text"><h4>${heading}</h4><p>${text}</p><p class="carddav-warning">${WARNING}</p></div>`;
}

function dialog(kit, variant, { primary = { label: "Continue" }, step } = {}) {
  const head = `<div class="wf-modal-title">${kit.icon("AddressBook", { size: 22 })}${MODAL_TITLE}${kit.icon("X", { size: 20 })}</div>`;
  const footer = `<div class="carddav-footer">${kit.button({ label: "Cancel" })}${kit.button({ tone: "primary", ...primary })}</div>`;
  return `<div class="carddav-page"><div class="carddav-dialog">${head}${drawVisual(kit, variant, step)}${message(variant)}${footer}</div></div>`;
}

function phoneSheet(kit, variant, { step, ...options }) {
  return kit.phone(
    options,
    kit.topBar({ hasBack: true, title: "Connections" }),
    kit.modal(
      { icon: "AddressBook", title: MODAL_TITLE },
      drawVisual(kit, variant, step),
      message(variant),
      kit.buttonStack(
        { isFooter: true },
        { label: "Continue", tone: "primary" },
        { label: "Cancel" },
      ),
    ),
  );
}

function render(kit) {
  const steps = STEPS.map(([step, name, note]) =>
    kit.phone({ isFit: true, note, title: name, width: 330 }, drawVisual(kit, "E", step)),
  );
  const earlier = EARLIER.map((letter) => {
    const { name, note } = VARIANTS[letter];
    return phoneSheet(kit, letter, { note, title: name });
  });
  return [
    kit.section(
      "1. E. The story",
      "It repeats on this board. In the app it plays once and stops on the message.",
      kit.desktop({ title: "Desktop" }, dialog(kit, "E", { step: "live" })),
      kit.row(
        phoneSheet(kit, "E", { note: "It moves here too.", step: "live", title: "Phone" }),
        phoneSheet(kit, "E", {
          note: "The last step.",
          step: "message",
          theme: "dark",
          title: "Phone, dark",
        }),
        phoneSheet(kit, "E", {
          note: "The widest step.",
          step: "sync",
          title: "Small phone, 320px",
          width: 320,
        }),
      ),
    ),
    kit.section(
      "2. The steps",
      "One phone stays on the stage, so the steps read as one story.",
      kit.row(...steps),
    ),
    kit.section(
      "3. While it checks who you are",
      "",
      kit.desktop(
        { note: "Continue shows that it is working.", theme: "dark", title: "Loading, dark" },
        dialog(kit, "E", {
          primary: { icon: "Check", isLoading: true, label: "Continue" },
          step: "message",
        }),
      ),
    ),
    kit.section("4. Earlier ideas", "For comparison.", kit.row(...earlier)),
  ];
}

export { styles } from "./carddav-setup/styles.mjs";
export { render, status, title };

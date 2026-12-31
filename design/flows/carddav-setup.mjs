/** The first page of "Add device" in Settings: what CardDAV sync does, before the setup starts. */
import { drawStory } from "./carddav-setup/story.mjs";

const title = "CardDAV setup: the first page";
const status = "built";

const MODAL_TITLE = "Connect a device";
const WARNING = "Deletes sync too. A contact you delete on your phone is also deleted in Bondery.";
const WORDS = {
  heading: "Keep your contacts in sync",
  text: "Update someone in Bondery or on your phone, and the change shows up in both.",
};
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

const MESSAGE = `<div class="carddav-text"><h4>${WORDS.heading}</h4><p>${WORDS.text}</p><p class="carddav-warning">${WARNING}</p></div>`;

function dialog(kit, { primary = { label: "Continue" }, step } = {}) {
  const head = `<div class="wf-modal-title">${kit.icon("AddressBook", { size: 22 })}${MODAL_TITLE}${kit.icon("X", { size: 20 })}</div>`;
  const footer = `<div class="carddav-footer">${kit.button({ label: "Cancel" })}${kit.button({ tone: "primary", ...primary })}</div>`;
  return `<div class="carddav-page"><div class="carddav-dialog">${head}${drawStory(kit, step)}${MESSAGE}${footer}</div></div>`;
}

function phoneSheet(kit, { step, ...options }) {
  return kit.phone(
    options,
    kit.topBar({ hasBack: true, title: "Connections" }),
    kit.modal(
      { icon: "AddressBook", title: MODAL_TITLE },
      drawStory(kit, step),
      MESSAGE,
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
    kit.phone({ isFit: true, note, title: name, width: 330 }, drawStory(kit, step)),
  );
  return [
    kit.section(
      "1. The page",
      "It repeats on this board. In the app it plays once and stops on the message.",
      kit.desktop({ title: "Desktop" }, dialog(kit, { step: "live" })),
      kit.row(
        phoneSheet(kit, { note: "It moves here too.", step: "live", title: "Phone" }),
        phoneSheet(kit, {
          note: "The last step.",
          step: "message",
          theme: "dark",
          title: "Phone, dark",
        }),
        phoneSheet(kit, {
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
        dialog(kit, {
          primary: { icon: "Check", isLoading: true, label: "Continue" },
          step: "message",
        }),
      ),
    ),
  ];
}

export { styles } from "./carddav-setup/styles.mjs";
export { render, status, title };

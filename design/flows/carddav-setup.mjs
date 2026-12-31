/** The first page of "Add device" in Settings: what CardDAV sync does, before the setup starts. */
import { syncVisual } from "./carddav-setup/visual.mjs";

const title = "CardDAV setup: the first page";
const status = "proposed";

const MODAL_TITLE = "Connect a device";
const TEXT = `<div class="carddav-text"><h4>Your contacts, on your phone too</h4><p>Change a number in one place, and the other follows. Your notes stay in Bondery.</p><p class="carddav-warning">If you delete a Bondery contact on your phone, it is deleted in Bondery too.</p></div>`;
const FRAMES = [
  ["rest", "At rest", "Also the still picture for reduced motion."],
  ["fromPhone", "Phone to Bondery", "A change on the phone travels left."],
  ["toPhone", "Bondery to phone", "A change in Bondery travels right."],
];

function dialog(kit, { primary = { label: "Continue" }, step } = {}) {
  const head = `<div class="wf-modal-title">${kit.icon("AddressBook", { size: 22 })}${MODAL_TITLE}${kit.icon("X", { size: 20 })}</div>`;
  const footer = `<div class="carddav-footer">${kit.button({ label: "Cancel" })}${kit.button({ tone: "primary", ...primary })}</div>`;
  return `<div class="carddav-page"><div class="carddav-dialog">${head}${syncVisual(step)}${TEXT}${footer}</div></div>`;
}

function phoneSheet(kit, options) {
  return kit.phone(
    options,
    kit.topBar({ hasBack: true, title: "Connections" }),
    kit.modal(
      { icon: "AddressBook", title: MODAL_TITLE },
      syncVisual(),
      TEXT,
      kit.buttonStack(
        { isFooter: true },
        { label: "Continue", tone: "primary" },
        { label: "Cancel" },
      ),
    ),
  );
}

function render(kit) {
  const frames = FRAMES.map(([step, name, note]) =>
    kit.phone({ isFit: true, note, title: name, width: 330 }, syncVisual(step)),
  );
  return [
    kit.section(
      "1. The page",
      "One picture, one sentence, one warning.",
      kit.desktop(
        { note: "The dot moves here as it would in the app.", title: "Desktop" },
        dialog(kit, { step: "live" }),
      ),
      kit.row(
        phoneSheet(kit, { note: "Everything fits without a scroll.", title: "Phone" }),
        phoneSheet(kit, { note: "The same colors by role.", theme: "dark", title: "Phone, dark" }),
        phoneSheet(kit, { note: "320px, the smallest phone.", title: "Small phone", width: 320 }),
      ),
    ),
    kit.section(
      "2. The picture",
      "The nodes and the line come from the extension dialog. Purple marks the contact that changed.",
      kit.row(...frames),
    ),
    kit.section(
      "3. While it checks who you are",
      "",
      kit.desktop(
        { note: "Continue shows that it is working.", theme: "dark", title: "Loading, dark" },
        dialog(kit, { primary: { icon: "Check", isLoading: true, label: "Continue" } }),
      ),
    ),
  ];
}

export { styles } from "./carddav-setup/styles.mjs";
export { render, status, title };

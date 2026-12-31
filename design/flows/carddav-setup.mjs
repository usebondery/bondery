/** The first page of "Add device" in Settings: what CardDAV sync does, before the setup starts. */
import { drawVisual } from "./carddav-setup/visual.mjs";

const title = "CardDAV setup: the first page";
const status = "proposed";

const MODAL_TITLE = "Connect a device";
const WARNING = "If you delete a Bondery contact on your phone, it is deleted in Bondery too.";
const VARIANTS = {
  A: {
    heading: "Your contacts, on your phone too",
    motion: "The dot travels both ways.",
    name: "A. The line",
    note: "Shows how it works. Closest to the extension dialog.",
    text: "Change a number in one place, and the other follows. Your notes stay in Bondery.",
  },
  B: {
    heading: "One contact, two places",
    motion: "The new number appears on the phone, then in Bondery.",
    name: "B. The contact",
    note: "Shows what syncs, with one real contact.",
    text: "Change a number in one place, and the other follows. Your notes stay in Bondery.",
  },
  C: {
    heading: "Know who is calling",
    motion: "The phone rises once, when the dialog opens.",
    name: "C. The call",
    note: "Shows why you want it.",
    text: "Your Bondery contacts join your phone’s address book. Changes sync both ways.",
  },
  D: {
    heading: "Bondery in your contacts app",
    motion: "The apps move out from behind Bondery once, when the dialog opens.",
    name: "D. The apps",
    note: "Shows that it works with the app you have.",
    text: "Changes sync both ways. Android connects through the DAVx⁵ app.",
  },
};
/** The newest idea is first. */
const LETTERS = ["D", "A", "B", "C"];

function message(variant) {
  const { heading, text } = VARIANTS[variant];
  return `<div class="carddav-text"><h4>${heading}</h4><p>${text}</p><p class="carddav-warning">${WARNING}</p></div>`;
}

function dialog(kit, variant, { isLive, primary = { label: "Continue" } } = {}) {
  const head = `<div class="wf-modal-title">${kit.icon("AddressBook", { size: 22 })}${MODAL_TITLE}${kit.icon("X", { size: 20 })}</div>`;
  const footer = `<div class="carddav-footer">${kit.button({ label: "Cancel" })}${kit.button({ tone: "primary", ...primary })}</div>`;
  return `<div class="carddav-page"><div class="carddav-dialog">${head}${drawVisual(kit, variant, isLive)}${message(variant)}${footer}</div></div>`;
}

function phoneSheet(kit, variant, options) {
  return kit.phone(
    options,
    kit.topBar({ hasBack: true, title: "Connections" }),
    kit.modal(
      { icon: "AddressBook", title: MODAL_TITLE },
      drawVisual(kit, variant),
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
  const phones = LETTERS.map((letter) => {
    const { name, note } = VARIANTS[letter];
    return phoneSheet(kit, letter, { note, title: name });
  });
  const desktops = LETTERS.map((letter) => {
    const { motion, name } = VARIANTS[letter];
    return kit.desktop(
      { note: motion, title: `${name}, desktop` },
      dialog(kit, letter, { isLive: true }),
    );
  });
  const darkPhones = LETTERS.map((letter) =>
    phoneSheet(kit, letter, { theme: "dark", title: `${VARIANTS[letter].name}, dark` }),
  );
  const smallPhones = LETTERS.map((letter) =>
    phoneSheet(kit, letter, { title: `${VARIANTS[letter].name}, 320px`, width: 320 }),
  );
  return [
    kit.section(
      "1. Four ideas",
      "The steps, buttons and warning are the same.",
      kit.row(...phones),
    ),
    kit.section("2. Desktop", "The pictures move here as they would in the app.", ...desktops),
    kit.section("3. Dark", "", kit.row(...darkPhones)),
    kit.section("4. The smallest phone", "", kit.row(...smallPhones)),
    kit.section(
      "5. While it checks who you are",
      "The same for each idea.",
      kit.desktop(
        { note: "Continue shows that it is working.", theme: "dark", title: "Loading, dark" },
        dialog(kit, "B", { primary: { icon: "Check", isLoading: true, label: "Continue" } }),
      ),
    ),
  ];
}

export { styles } from "./carddav-setup/styles.mjs";
export { render, status, title };

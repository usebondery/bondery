/** Addresses: one card with the real map and the rows. The map is a capture of `PeopleMap`. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { box, emoji } from "../person/parts.mjs";
import { desktop, phone } from "./shared.mjs";

// The webapp gets its flags from this package too.
const requireFromWebapp = createRequire(
  new URL("../../../apps/webapp/package.json", import.meta.url),
);
const ADDRESSES = [
  { country: "gb", icon: "🏠", name: "Home", text: "12 St James's Square, London" },
  { country: "gb", icon: "💼", name: "Work", text: "1 Dorset Street, London" },
];
const SVG_ID = / id="[^"]*"/u;
const MAPS = { dark: "map-phone-dark", desktop: "map-desktop", light: "map-phone" };

const flag = (country) => {
  const svg = readFileSync(
    requireFromWebapp.resolve(`flag-icons/flags/4x3/${country}.svg`),
    "utf8",
  );
  return svg.replace("<svg", '<svg class="facts-flag" aria-hidden="true"').replace(SVG_ID, "");
};
const map = (kit, name) =>
  kit.image(`person-facts/${MAPS[name]}.png`, "Map of London with a pin for each address");
const addressRow = (parts, { country, icon, name, text }) =>
  box(
    "fact",
    emoji(icon),
    `<div><b>${name}</b><p class="facts-place">${country ? flag(country) : ""}${text}</p></div>`,
    parts.dots,
  );
const addressRows = (parts) => ADDRESSES.map((address) => addressRow(parts, address)).join("");
/** The map with the rows attached below it. */
const addressCard = (kit, parts, theme) =>
  kit.card(`<div class="facts-plug">${map(kit, theme)}${addressRows(parts)}</div>`);

function addresses(kit, parts) {
  const heading = ["Addresses", "Add address"];
  const manual = { icon: "📍", name: "Other", text: "The cottage by the mill" };
  return kit.section(
    "2. Addresses",
    "One card: the map and the rows touch. The map, its pins and its buttons are the real component of the app.",
    kit.row(
      phone(
        kit,
        { note: "A tap on a row moves the map to that address.", title: "Phone" },
        heading,
        addressCard(kit, parts, "light"),
      ),
      phone(
        kit,
        {
          note: "The map stays light today. Only its buttons turn dark.",
          theme: "dark",
          title: "Phone, dark",
        },
        heading,
        addressCard(kit, parts, "dark"),
      ),
      phone(
        kit,
        {
          note: "Typed by hand, so the app knows no place. No flag and no map.",
          title: "Address without a place",
        },
        heading,
        kit.card(addressRow(parts, manual)),
      ),
    ),
    desktop(
      { kit, parts },
      {
        note: "Rows in the first column, the map attached at the side. The map grows with the rows.",
        title: "Desktop",
      },
      heading,
      kit.card(
        `<div class="facts-beside"><div>${addressRows(parts)}</div>${map(kit, "desktop")}</div>`,
      ),
    ),
    kit.bullets(
      "<b>The flag</b> is before the address, where it reads as part of the place. The end of the row stays free for the dots.",
      "<b>The map opens with every pin in view.</b> Today it opens between two addresses that are far apart, and shows neither.",
    ),
  );
}

export { addressCard, addresses, flag };

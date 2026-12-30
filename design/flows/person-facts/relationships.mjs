/** Three variants of the relationships. */
import { desktop, grid, phone } from "./shared.mjs";

const PEOPLE = [
  { group: "Family", initials: "WK", name: "William King", role: "Spouse" },
  { group: "Family", initials: "BK", name: "Byron King", role: "Child" },
  { group: "Work", initials: "CB", name: "Charles Babbage", role: "Colleague" },
  { group: "Friends", initials: "MS", name: "Mary Somerville", role: "Friend" },
];
const GROUPS = ["Family", "Work", "Friends"];

function relationships(kit, parts) {
  const heading = ["Relationships", "Add relationship"];
  const row = ({ initials, name, role }) =>
    parts.fact({ leading: parts.face(initials, 42), text: role, title: name });
  const people = (name) => PEOPLE.filter((person) => person.group === name);
  const group = (name) =>
    `<div class="facts-people"><p>${name}</p>${kit.card(...people(name).map(row))}</div>`;
  const portrait = ({ initials, name, role }) =>
    `<div class="facts-portrait">${parts.face(initials, 64)}<b>${name}</b><p>${role}</p></div>`;
  return kit.section(
    "3. Relationships: still open",
    "Today: a sentence with three pickers over three lines. Here a row says who the other person is to Ada.",
    kit.row(
      phone(
        kit,
        {
          note: "Same shape as the dates. A tap opens that person.",
          title: "A. Simple rows (my pick)",
        },
        heading,
        kit.card(...PEOPLE.map(row)),
      ),
      phone(
        kit,
        { note: "Good for big families, long for two people.", title: "B. Grouped" },
        heading,
        ...GROUPS.map(group),
      ),
      phone(
        kit,
        {
          note: "Warm, and quick to scan. No room for dots, so a tap opens a menu.",
          title: "C. Faces",
        },
        heading,
        `<div class="facts-faces">${PEOPLE.map(portrait).join("")}</div>`,
      ),
    ),
    desktop(
      { kit, parts },
      { note: "The rows fill two columns.", title: "A. Simple rows, desktop" },
      heading,
      grid(2, ...PEOPLE.map((person) => kit.card(row(person)))),
    ),
    desktop(
      { kit, parts },
      { note: "One column per group.", title: "B. Grouped, desktop" },
      heading,
      grid(3, ...GROUPS.map(group)),
    ),
    desktop(
      { kit, parts },
      { note: "All faces in one line. A click opens the menu.", title: "C. Faces, desktop" },
      heading,
      `<div class="facts-faces" data-wide>${PEOPLE.map(portrait).join("")}</div>`,
    ),
  );
}

export { PEOPLE, relationships };

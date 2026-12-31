/** Sample people and the parts that the phone and the desktop share. */
import { missingArt } from "../missing/drawings.mjs";

const TOTAL = 248;

const ADA = {
  channels: ["Phone", "Mail", "BrandLinkedin"],
  headline: "Analyst, Analytical Engine",
  initials: "AL",
  last: "Dec 28",
  location: "London, UK",
  name: "Ada Lovelace",
};
const ALAN = {
  channels: ["Mail"],
  headline: "Mathematician, Bletchley Park",
  initials: "AT",
  last: "Nov 2",
  location: "Manchester, UK",
  name: "Alan Turing",
};
const ANNIE = {
  channels: ["Phone"],
  headline: "Rocket scientist, NASA",
  initials: "AE",
  last: "Dec 12",
  location: "Cleveland, US",
  name: "Annie Easley",
};
const BARBARA = {
  channels: ["Mail", "BrandLinkedin"],
  headline: "Professor, MIT",
  initials: "BL",
  last: "Dec 19",
  location: "Boston, US",
  name: "Barbara Liskov",
};
const DENNIS = {
  channels: ["Mail"],
  headline: "Language designer, Bell Labs",
  initials: "DR",
  last: "Oct 8",
  location: "New Jersey, US",
  name: "Dennis Ritchie",
};
const DONALD = {
  channels: ["World"],
  headline: "Author, Stanford",
  initials: "DK",
  last: "",
  location: "Stanford, US",
  name: "Donald Knuth",
};
const GRACE = {
  channels: ["Phone", "Mail"],
  headline: "Rear admiral, US Navy",
  initials: "GH",
  last: "Dec 30",
  location: "Arlington, US",
  name: "Grace Hopper",
};
const GRADY = {
  channels: ["Mail"],
  headline: "Software architect",
  initials: "GB",
  last: "Sep 14",
  location: "Maui, US",
  name: "Grady Booch",
};

/** Sorted by name: a heading for each first letter. */
const BY_NAME = [
  { people: [ADA, ALAN, ANNIE], title: "A" },
  { people: [BARBARA], title: "B" },
  { people: [DENNIS, DONALD], title: "D" },
  { people: [GRACE, GRADY], title: "G" },
];
/** Sorted by last interaction: a heading for each period. */
const BY_INTERACTION = [
  { people: [GRACE, ADA, BARBARA, ANNIE], title: "December" },
  { people: [ALAN], title: "November" },
  { people: [DENNIS], title: "October" },
  { people: [GRADY], title: "September" },
  { people: [DONALD], title: "Never" },
];
const TAGGED = [
  { people: [ADA, ALAN], title: "A" },
  { people: [BARBARA], title: "B" },
  { people: [DENNIS], title: "D" },
  { people: [GRACE], title: "G" },
];
const UNUSUAL = [
  {
    people: [
      {
        headline: "Mathematician and writer who worked on the Analytical Engine",
        initials: "AK",
        name: "Augusta Ada King, Countess of Lovelace",
      },
      { headline: "", initials: "AN", location: "", name: "Anna" },
      { headline: "", initials: "AN", location: "Prague, Czechia", name: "Anna" },
    ],
    title: "A",
  },
  {
    people: [{ headline: "Neighbor, second floor", initials: "李", name: "李小龍" }],
    title: "#",
  },
];

const box = (name, ...parts) => `<div class="people-${name}">${parts.flat().join("")}</div>`;
const createMessage =
  (kit) =>
  ({ actions, drawing, icon, text: words, title }) =>
    box(
      "message",
      drawing ? missingArt(drawing) : kit.tile(icon),
      `<strong>${title}</strong>`,
      words && `<p>${words}</p>`,
      actions.map(kit.button),
    );

function createParts(kit) {
  const face = ({ initials }, isChecked) =>
    isChecked
      ? `<span class="people-face" data-checked>${kit.icon("Check", { size: 24, stroke: 3 })}</span>`
      : `<span class="people-face">${initials}</span>`;

  /** The second line helps to tell two people with one name apart. Without a value there is none. */
  const text = ({ headline, location, name }) => {
    const detail = headline || location;
    return box("text", `<b>${name}</b>`, detail ? `<p>${detail}</p>` : "");
  };

  const row = (person, { hasDate, held, selected = [] } = {}) => {
    const isChecked = selected.includes(person.initials);
    const trailing =
      hasDate && person.last ? `<span class="people-date">${person.last}</span>` : "";
    const isHeld = held === person.initials;
    const state = `${isChecked ? " data-checked" : ""}${isHeld ? " data-held" : ""}`;
    return `<div class="people-row"${state}>${face(person, isChecked)}${text(person)}${trailing}</div>`;
  };

  const list = (groups, options) =>
    kit.card(
      ...groups.map(
        ({ people, title }) =>
          box("letter", title) + people.map((person) => row(person, options)).join(""),
      ),
    );

  const skeleton = (count) =>
    kit.card(
      ...Array.from(
        { length: count },
        () => '<div class="people-row" data-skeleton><i></i><div><i></i><i></i></div></div>',
      ),
    );

  /** One line that is always there, so a filter or a selection never moves the list. */
  const summary = ({ action = "Select", count = `${TOTAL} people` } = {}) =>
    box("summary", `<span>${count}</span>`, action ? `<u>${action}</u>` : "");

  return {
    face,
    list,
    message: createMessage(kit),
    row,
    skeleton,
    summary,
    text,
  };
}

export { BY_INTERACTION, BY_NAME, box, createParts, GRACE, GRADY, TAGGED, TOTAL, UNUSUAL };

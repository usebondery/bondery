/** Sample people and the parts that the three ideas share. Today is Tuesday, January 5. */
const ADA = { headline: "Analyst, Analytical Engine", hue: "#7950f2", name: "Ada Lovelace" };
const ALAN = { headline: "Mathematician, Bletchley Park", hue: "#1c7ed6", name: "Alan Turing" };
const ANNIE = { headline: "Rocket scientist, NASA", hue: "#e8590c", name: "Annie Easley" };
const BARBARA = { headline: "Professor, MIT", hue: "#2b8a3e", name: "Barbara Liskov" };
const DENNIS = { headline: "Language designer, Bell Labs", hue: "#1098ad", name: "Dennis Ritchie" };
const DONALD = { headline: "Author, Stanford", hue: "#e64980", name: "Donald Knuth" };
const EDSGER = { headline: "", hue: "#e8590c", name: "Edsger Dijkstra" };
const GRACE = { headline: "Rear admiral, US Navy", hue: "#7950f2", name: "Grace Hopper" };
const GRADY = { headline: "Software architect", hue: "#1c7ed6", name: "Grady Booch" };

const NOTE = "She builds a new team in March. Ask how the hiring goes.";
const WAYS = [
  ["📞", "Call"],
  ["💬", "Message"],
  ["📧", "Email"],
  ["☕", "Coffee"],
  ["🍽️", "Meal"],
  ["👔", "Meeting"],
];
const NAV = [
  ["Home", "Home"],
  ["Timeline", "Interactions"],
  ["User", "People"],
  ["HeartHandshake", "Keep in touch"],
  ["UsersGroup", "Groups"],
  ["Map2", "Map"],
];

const box = (name, ...parts) =>
  `<div class="home-${name}">${parts
    .flat()
    .filter((part) => typeof part === "string")
    .join("")}</div>`;
const initials = ({ name }) =>
  name
    .split(" ")
    .map(([letter]) => letter)
    .join("");
const title = (text, detail) =>
  box("title", `<h4>${text}</h4>`, detail && `<p class="home-lead">${detail}</p>`);
const label = (text, link) =>
  box("label", `<span>${text}</span>`, link && `<u class="home-link">${link}</u>`);

function createParts(kit) {
  const face = (person, size = 44) =>
    `<span class="home-face" style="--face:${size}px;--hue:${person.hue}">${initials(person)}</span>`;
  const text = (name, detail) => box("text", `<b>${name}</b>`, detail && `<p>${detail}</p>`);
  const row = (person, detail, trailing = "") =>
    box("row", face(person), text(person.name, detail), trailing);
  const talk = (mark, name, detail, date) =>
    box(
      "row",
      `<span class="home-mark">${mark}</span>`,
      text(name, detail),
      `<span class="home-date">${date}</span>`,
    );
  const open = `<span class="wf-dim">${kit.icon("ChevronDown")}</span>`;

  /** Home keeps the logotype in the top bar, as the other pages keep their title there. */
  const bar = kit.topBar({ title: '<span class="home-logo"></span>Bondery' });
  const floating = [
    kit.searchButton(),
    `<span class="home-second">${kit.icon("UserPlus", { size: 24 })}</span>`,
    `<span class="home-first">${kit.icon("CalendarPlus", { size: 28 })}</span>`,
  ].join("");

  const ways = (names, selected) =>
    box(
      "ways",
      WAYS.filter(([, name]) => names.includes(name)).map(
        ([mark, name]) =>
          `<span${name === selected ? " data-selected" : ""}><i>${mark}</i>${name}</span>`,
      ),
    );
  const memory = (head, words) => box("memory", `<p>${head}</p>`, words);

  const sidebar = `<nav class="home-nav wf-hide-narrow"><strong><span class="home-logo"></span>Bondery</strong>${NAV.map(
    ([icon, name]) => `<div${name === "Home" ? " data-active" : ""}>${kit.icon(icon)}${name}</div>`,
  ).join("")}</nav>`;
  const app = (...parts) => box("app", sidebar, box("page", ...parts));

  const latest = kit.card(
    talk("☕", "Coffee with Dennis", "Lent him the book on Unix.", "Yesterday"),
    talk("📞", "Call with Ada", "Sends her notes on the engine.", "Dec 28"),
    talk("👔", "Meeting with Annie, Donald", "Plan for the spring talk.", "Dec 19"),
  );

  return { app, bar, face, floating, latest, memory, open, row, sidebar, talk, text, ways };
}

export {
  ADA,
  ALAN,
  ANNIE,
  BARBARA,
  box,
  createParts,
  DENNIS,
  DONALD,
  EDSGER,
  GRACE,
  GRADY,
  label,
  NOTE,
  title,
};

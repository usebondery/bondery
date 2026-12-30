/** Important dates: rows in order of time, with a calendar tile and a chip for the time left. */
import { box } from "../person/parts.mjs";
import { desktop, phone } from "./shared.mjs";

/** The chip gets warmer as the date gets closer. */
const URGENCY = {
  later: "#868e96",
  month: "#f59f00",
  today: "#e03131",
  week: "#f76707",
};
const DATES = [
  {
    day: "4",
    icon: "📛",
    month: "Jan",
    name: "Name day",
    note: "Send a card",
    remind: "1 day before",
    urgency: "week",
    when: "In 5 days",
  },
  {
    day: "20",
    icon: "🎓",
    month: "Jan",
    name: "Graduation",
    note: "Ceremony in Cambridge",
    remind: "7 days before",
    urgency: "month",
    when: "In 3 weeks",
  },
  {
    day: "8",
    icon: "💍",
    month: "Jul",
    name: "Anniversary",
    note: "With William",
    urgency: "later",
    when: "In 6 months",
  },
  {
    day: "10",
    icon: "🎂",
    month: "Dec",
    name: "Birthday",
    note: "Likes books",
    remind: "7 days before",
    urgency: "later",
    when: "In 11 months",
  },
];
const LEGEND = [
  { text: "The day itself", urgency: "today", when: "Today" },
  { text: "Within 7 days", urgency: "week", when: "In 5 days" },
  { text: "Within 30 days", urgency: "month", when: "In 3 weeks" },
  { text: "Everything after that", urgency: "later", when: "In 6 months" },
];

const leaf = ({ day, month }) =>
  `<span class="facts-leaf"><em>${month}</em><strong>${day}</strong></span>`;
const chip = ({ urgency, when }) =>
  `<span class="facts-chip" style="--chip:${URGENCY[urgency]}">${when}</span>`;
const bell = (kit, remind) =>
  `<p class="facts-bell">${kit.icon(remind ? "Bell" : "BellOff", { size: 16 })}${remind ?? "Don't notify"}</p>`;

/** `hasNote` adds the note as a column, which only desktop has room for. */
const dateRow = (kit, parts, date, hasNote) =>
  box(
    "fact facts-date",
    leaf(date),
    `<div><b>${date.icon} ${date.name}</b>${bell(kit, date.remind)}</div>`,
    hasNote ? `<span class="facts-note">${date.note}</span>` : "",
    chip(date),
    parts.dots,
  );

function dates(kit, parts) {
  const heading = ["Important Dates", "Add date"];
  const rows = kit.card(...DATES.map((date) => dateRow(kit, parts, date)));
  return kit.section(
    "1. Important dates",
    "The next date is first. The reminder is below the name, and the time left is a chip at the end.",
    kit.row(
      phone(kit, { note: "A tap on a row opens the form.", title: "Phone" }, heading, rows),
      phone(kit, { note: "The same rows.", theme: "dark", title: "Phone, dark" }, heading, rows),
      phone(
        kit,
        { note: "The chip moves below the reminder.", title: "Smallest phone", width: 320 },
        heading,
        rows,
      ),
      kit.phone(
        { isFit: true, note: "The words say it too, not only the color.", title: "Chip colors" },
        box(
          "list",
          ...LEGEND.map(
            (step) => `<div class="facts-legend">${chip(step)}<p>${step.text}</p></div>`,
          ),
        ),
      ),
    ),
    desktop(
      { kit, parts },
      { note: "The same rows, not columns. The extra width goes to the note.", title: "Desktop" },
      heading,
      kit.card(...DATES.map((date) => dateRow(kit, parts, date, true))),
    ),
  );
}

export { DATES, dateRow, dates };

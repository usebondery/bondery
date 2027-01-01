/** Idea C, "Your week": what comes and what happened, on one line through time. */
import { ADA, ALAN, BARBARA, box, DENNIS, GRACE, label, title } from "./parts.mjs";

const TODAY = 5;
const DAYS = [
  { count: 1, day: 4, name: "Mon" },
  { count: 1, day: 5, isToday: true, name: "Tue" },
  { count: 1, day: 6, name: "Wed" },
  { count: 0, day: 7, name: "Thu" },
  { count: 1, day: 8, name: "Fri" },
  { count: 0, day: 9, name: "Sat" },
  { count: 0, day: 10, name: "Sun" },
];

function createWeek(kit, parts, chat) {
  const strip = (days = DAYS) =>
    box(
      "week",
      days.map(
        ({ count, day: date, isToday, name }) =>
          `<div${isToday ? " data-today" : ""}>${name}<b>${date}</b><i${count ? " data-full" : ""}></i></div>`,
      ),
    );
  const day = (name, date, ...cards) =>
    box("day", box("when", `<b>${name}</b>`, `<p>${date}</p>`), box("events", cards));
  const coming = [
    day("Today", "Jan 5", kit.card(parts.row(GRACE, "Time to talk. Last: coffee, 6 weeks ago"))),
    day("Wed", "Jan 6", kit.card(parts.row(ALAN, "🎂 Birthday"))),
    day("Fri", "Jan 8", kit.card(parts.row(BARBARA, "Time to talk. Last: meeting, in September"))),
  ].join("");
  const earlier = [
    day(
      "Mon",
      "Dec 28",
      kit.card(parts.talk("📞", "Call with Ada", "Sends her notes on the engine.", "")),
    ),
    day(
      "Wed",
      "Dec 30",
      kit.card(parts.talk("💬", "Message to Alan", '<u class="home-link">Add a note</u>', "")),
    ),
    label("This week"),
    day(
      "Mon",
      "Jan 4",
      kit.card(parts.talk("☕", "Coffee with Dennis", "Lent him the book on Unix.", "")),
    ),
  ].join("");
  const home = (options) =>
    kit.phone(
      { isScrollable: true, ...options },
      parts.bar,
      kit.content(
        {},
        title("Your week", "2 people to talk to, 1 birthday"),
        strip(),
        coming,
        label("Later this month"),
        day("Mon", "Jan 18", kit.card(parts.row(ADA, "🎂 Birthday"))),
        day("Fri", "Jan 22", kit.card(parts.row(DENNIS, "Time to talk. Last: coffee, yesterday"))),
      ),
      chat.dock,
    );
  return { chat, day, earlier, home, strip };
}

function scrolledBack(kit, parts, { chat, day, earlier, strip }) {
  return kit.phone(
    {
      isScrollable: true,
      note: "Scroll up for the past. A talk without a note asks for one, once.",
      title: "C: looking back",
    },
    parts.bar,
    kit.content(
      {},
      strip(),
      label("Last week", "Back to today"),
      earlier,
      day("Today", "Jan 5", kit.card(parts.row(GRACE, "Time to talk"))),
    ),
    chat.dock,
  );
}

function quietWeek(kit, parts, { chat, strip }) {
  const empty = DAYS.map((day) => ({ ...day, count: 0 }));
  return kit.phone(
    {
      note: "An empty week is normal here. That is the weak side of this idea.",
      title: "C: a quiet week",
    },
    parts.bar,
    kit.content(
      {},
      title("Your week", "Nothing planned"),
      strip(empty),
      box(
        "calm",
        kit.tile("Calendar"),
        "<h4>A quiet week</h4>",
        "<p>A good time to talk to someone you have not seen for a while.</p>",
      ),
      kit.card(parts.row(BARBARA, "You last talked in September")),
      kit.button({ icon: "HeartHandshake", label: "Choose who to keep in touch with" }),
    ),
    chat.dock,
  );
}

function desktop(kit, parts, { chat }) {
  const event = (person, detail) =>
    box("event", parts.face(person, 32), `<b>${person.name}</b>`, `<p>${detail}</p>`);
  const events = new Map([
    [4, event(DENNIS, "☕ Coffee")],
    [5, event(GRACE, "Time to talk")],
    [6, event(ALAN, "🎂 Birthday")],
    [8, event(BARBARA, "Time to talk")],
  ]);
  const columns = DAYS.map(
    ({ day, name }) =>
      `<div class="home-column${[5, 6, 8].includes(day) ? "" : " wf-hide-narrow"}"${day === TODAY ? " data-today" : ""}><p>${name} <b>${day}</b></p>${events.get(day) ?? ""}</div>`,
  );
  return kit.desktop(
    {
      note: "The week turns sideways. Past days stay on the left, so Monday's coffee is next to Friday's plan.",
      title: "C: desktop",
    },
    parts.app(
      chat.header,
      title("Your week", "2 people to talk to, 1 birthday"),
      box("columns-week", columns),
      label("Latest", "See all"),
      parts.latest,
    ),
  );
}

function weekSection(kit, parts, week) {
  return kit.section(
    "C. Your week",
    "“It is Sunday evening. What comes, and what did I miss?” Dates, people to talk to and past interactions share one line through time. Home opens at today.",
    kit.row(scrolledBack(kit, parts, week), quietWeek(kit, parts, week)),
    desktop(kit, parts, week),
  );
}

export { createWeek, weekSection };

/** What every idea needs: loading, first visit, a failed part, dark and the smallest phone. */
import { missingArt } from "../missing/drawings.mjs";
import { ADA, box, label, title } from "./parts.mjs";

const IDEAS = [
  {
    job: "I have five minutes. Who should I talk to, and about what?",
    name: "A. Who is next",
    needs: "One field for names and questions, and a first step to choose people. The data exists.",
    risk: "Empty until a few people have a frequency.",
    who: "Founders with weak ties",
  },
  {
    job: "I know what I want. Let me say it.",
    name: "B. Ask first",
    needs: "The chat composer and recent chats on Home.",
    risk: "You must know what to ask, and a free account has 5 questions a month.",
    who: "Premium users, and networkers after an event",
  },
  {
    job: "What comes this week, and what did I miss?",
    name: "C. Your week",
    needs: "One list from dates, keep in touch and interactions, loaded in both directions.",
    risk: "Most weeks are almost empty, and people already have a calendar.",
    who: "People who plan once a week",
  },
];

function loading(kit, parts, chat) {
  const line = '<div class="home-row" data-skeleton><i></i><div><i></i><i></i></div></div>';
  return kit.phone(
    {
      note: "Blocks of the real size, so nothing jumps. The field works at once.",
      title: "Loading",
    },
    parts.bar,
    kit.content(
      {},
      '<div class="home-blank"></div>',
      kit.card('<div class="home-blank" data-tall></div>'),
      kit.card(line, line),
      kit.card(line, line),
    ),
    chat.dock,
  );
}

function firstVisit(kit, parts, chat) {
  return kit.phone(
    {
      note: "One screen and one main step. It replaces the Getting started list on an empty account.",
      title: "First visit",
    },
    parts.bar,
    kit.content(
      { isCentered: true },
      box(
        "calm",
        missingArt("person"),
        "<h4>Start with the people you know</h4>",
        "<p>Import your contacts. Then Home tells you who to talk to next.</p>",
      ),
      kit.buttonStack(
        { align: "center" },
        { icon: "FileImport", label: "Import contacts", tone: "primary" },
        { icon: "UserPlus", label: "Create person", tone: "outline" },
      ),
    ),
    chat.dock,
  );
}

function failedPart(kit, parts, chat) {
  return kit.phone(
    {
      isScrollable: true,
      note: "One part fails alone. The rest of Home, and the field, still work.",
      title: "A part did not load",
    },
    parts.bar,
    kit.content(
      {},
      title("Who to say hello to"),
      kit.card(
        box(
          "failed",
          "<b>Couldn't load who is next</b>",
          "<p>Check your connection and try again.</p>",
          kit.button({ icon: "Refresh", label: "Retry" }),
        ),
      ),
      label("Later this month"),
      kit.card(parts.row(ADA, "🎂 Birthday on January 18", parts.open)),
      label("Latest"),
      parts.latest,
    ),
    chat.dock,
  );
}

function stateSection(kit, parts, { ask, chat, next, week }) {
  const small = { width: 320 };
  const dark = { theme: "dark" };
  return [
    kit.section(
      "States that every idea shares",
      "Drawn with idea A.",
      kit.row(
        loading(kit, parts, chat),
        firstVisit(kit, parts, chat),
        failedPart(kit, parts, chat),
      ),
    ),
    kit.section(
      "Dark theme",
      "",
      kit.row(
        next.home({ ...dark, title: "A, dark" }),
        ask.home({ ...dark, title: "B, dark" }),
        week.home({ ...dark, title: "C, dark" }),
      ),
    ),
    kit.section(
      "The smallest phone, 320px",
      "",
      kit.row(
        next.home({ ...small, title: "A, 320px" }),
        ask.home({ ...small, title: "B, 320px" }),
        week.home({ ...small, title: "C, 320px" }),
      ),
    ),
  ].join("");
}

function glanceSection(kit, { ask, next, week }) {
  return kit.section(
    "Three ideas, three jobs",
    "The chat is on Home in all three. What differs is who speaks first: Bondery, you or the calendar. Today, a phone shows three count cards and five interactions before the first reminder, and nobody from Keep in touch.",
    kit.row(
      next.home({
        note: "Bondery speaks first: one person and one reason. The chat is at your thumb.",
        title: "A. Who is next",
      }),
      ask.home({
        note: "You speak first. The chat is the page, as on PostHog.",
        title: "B. Ask first",
      }),
      week.home({
        note: "Time speaks first: dates and people from today on, and the same chat.",
        title: "C. Your week",
      }),
    ),
  );
}

function compareSection(kit) {
  const cards = IDEAS.map(
    ({ job, name, needs, risk, who }) =>
      `<div><strong>${name}</strong><p>“${job}”</p><dl><dt>Best for</dt><dd>${who}</dd><dt>We must build</dt><dd>${needs}</dd><dt>Weak side</dt><dd>${risk}</dd></dl></div>`,
  );
  return kit.section(
    "Compare",
    "",
    box("compare", cards),
    kit.bullets(
      "<b>Recommended: A.</b> People open PostHog with a question. Many people open Bondery without one, so Home should suggest who to talk to, and the chat should help with the next step.",
      "<b>A still works without AI.</b> A free account has 5 AI messages a month, and some servers have no AI key. Then B loses its main part. A loses the questions and Help me write, and keeps the list.",
      "<b>Names never use an AI message.</b> Find, Log and Create work at once. Only a question goes to the chat.",
      "<b>Open decision:</b> are 5 free messages enough when the chat is on the first page?",
      "<b>Gone in all three:</b> the count cards, Recently added, Recently interacted and the info buttons. No count helps you decide, and People can sort by both dates.",
      "<b>No “10 days late” on Home.</b> “You last talked in September” says the same and does not blame you.",
      "<b>It worked when</b> more people log an interaction within a day of opening Home, and more people have a frequency after their first week.",
    ),
  );
}

export { compareSection, glanceSection, stateSection };

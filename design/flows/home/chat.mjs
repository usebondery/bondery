/** The field on Home that finds people and asks the AI chat, and the screens it leads to. */
import { ALAN, BARBARA, box, GRACE, GRADY } from "./parts.mjs";

const HINT = "Ask or find someone…";

function createChat(kit, parts) {
  /** `state`: `rest`, `typing` (above the keyboard) or `wide` (desktop). */
  const field = ({ hint = HINT, iconName = "Sparkles", isOff, query, state = "rest" } = {}) => {
    const end = query
      ? `<span class="home-send"${isOff ? " data-off" : ""}>${kit.icon("ArrowUp", { size: 22, stroke: 2.4 })}</span>`
      : `<span class="home-mic">${kit.icon("Microphone", { size: 22 })}</span>`;
    return `<div class="home-field" data-state="${state}">${kit.icon(iconName, { size: 24 })}${
      query ? `<b>${query}</b>` : `<span>${hint}</span>`
    }${end}</div>`;
  };
  const dock = box("dock", field());
  const action = (iconName, name, detail, state = "") =>
    `<div class="home-row"${state}>${kit.tile(iconName)}${parts.text(name, detail)}</div>`;
  const typing = ({ isOff, ...options }, query, ...results) =>
    kit.phone(
      options,
      parts.bar,
      box("results", results),
      field({ isOff, query, state: "typing" }),
      kit.keyboard(),
    );
  const said = (words) => `<div class="home-said">${words}</div>`;
  const thread = (options, name, ...messages) =>
    kit.phone(
      options,
      kit.topBar({ hasBack: true, title: name }),
      kit.content({}, ...messages),
      box("dock", field({ hint: "Ask as followup…" })),
    );
  /** Field and buttons in one line: the top of a desktop page. */
  const header = box(
    "header",
    field({ state: "wide" }),
    `<div class="wf-hide-narrow">${kit.button({ icon: "UserPlus", label: "Create person", tone: "outline" })}</div>`,
    `<div class="wf-hide-narrow">${kit.button({ icon: "CalendarPlus", label: "Log interaction", tone: "primary" })}</div>`,
  );
  return { action, dock, field, header, said, thread, typing };
}

function typingScreens(kit, parts, { action, typing }) {
  const log = `<span class="home-pill">${kit.icon("CalendarPlus")}Log</span>`;
  return [
    typing(
      {
        note: "Log interaction and Create person live here, so the two round buttons can go.",
        title: "Tap the field",
      },
      "",
      kit.card(
        action("Sparkles", "Who should I follow up with?", "Ask Bondery"),
        action("Sparkles", "Whose birthday is next?", "Ask Bondery"),
      ),
      kit.card(
        action("UserPlus", "Create person", ""),
        action("CalendarPlus", "Log interaction", ""),
      ),
    ),
    typing(
      {
        note: "People come first, at once and without AI. The best match is next to the field.",
        title: "Type a name",
      },
      "Gra",
      kit.card(
        action("UserPlus", "Create “Gra”", "New person"),
        parts.row(GRADY, GRADY.headline, log),
        parts.row(GRACE, GRACE.headline, log),
      ),
    ),
    typing(
      {
        note: "Only a question uses an AI message. The row says so before you send.",
        title: "Type a question",
      },
      "Who do I know at MIT?",
      kit.card(action("Sparkles", "Ask Bondery", "Uses 1 of your 4 AI messages")),
    ),
  ];
}

function answerScreens(kit, parts, { action, field, said, thread, typing }) {
  return [
    thread(
      {
        note: "The answer opens in Chats, as today. Back returns to Home.",
        title: "The answer",
      },
      "People at MIT",
      said("Who do I know at MIT?"),
      "<div>One person works there. Another one gave a talk there last year.</div>",
      kit.card(
        parts.row(BARBARA, "Professor, MIT"),
        parts.row(ALAN, "Talk at MIT, in your notes from May"),
      ),
      "<div>You last talked to Barbara in September. Do you want help with a message?</div>",
    ),
    typing(
      {
        isOff: true,
        note: "Free has 5 messages a month. Names, Log and Create still work without them.",
        title: "No messages left",
      },
      "Who do I know at MIT?",
      kit.card(
        action("Sparkles", "No AI messages left", "You get 5 new ones on February 1", " data-off"),
        box("offer", kit.button({ label: "Upgrade to Premium", tone: "outline" })),
      ),
    ),
    kit.phone(
      {
        isFit: true,
        note: "A server without an AI key shows the same field. It only finds people.",
        title: "Self-hosted, without AI",
      },
      field({ hint: "Find someone…", iconName: "Search" }),
    ),
  ];
}

function chatSection(kit, parts, chat) {
  return kit.section(
    "The chat on Home",
    "One field finds people and asks Bondery. It takes the place of the search button and the two round buttons, so the phone has one thing at your thumb. Ideas A and C use it as drawn here. Idea B puts it at the top.",
    kit.row(typingScreens(kit, parts, chat)),
    box("gap"),
    kit.row(answerScreens(kit, parts, chat)),
  );
}

export { chatSection, createChat };

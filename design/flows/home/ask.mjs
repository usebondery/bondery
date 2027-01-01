/** Idea B, "Ask first": the chat is the page, as on the home page of PostHog. */
import { box, EDSGER, label, title } from "./parts.mjs";

const QUESTION = "How can I help you build better bonds?";
const PROMPTS = [
  "Who should I follow up with?",
  "I had coffee with Dennis yesterday",
  "Whose birthday is next?",
];

function createAsk(kit, parts) {
  const composer = ({ hint = "Ask, or say what happened…", isOff } = {}) =>
    `<div class="home-composer"${isOff ? " data-off" : ""}><p>${hint}</p><div><span class="home-mic">${kit.icon("Microphone", { size: 22 })}</span><span class="home-send">${kit.icon("ArrowUp", { size: 22, stroke: 2.4 })}</span></div></div>`;
  const prompts = box(
    "prompts",
    PROMPTS.map((text) => `<span>${text}</span>`),
  );
  const nudge = kit.card(
    box(
      "row",
      kit.tile("HeartHandshake"),
      parts.text("3 people to say hello to", "Grace, Barbara and Alan"),
      `<span class="wf-dim">${kit.icon("ChevronRight")}</span>`,
    ),
  );
  const chats = kit.card(
    ...[
      ["People at MIT", "2h"],
      ["A gift for Ada", "3d"],
      ["Who can help with printing?", "8d"],
    ].map(([name, age]) =>
      box("row", parts.text(name, ""), `<span class="home-date">${age}</span>`),
    ),
  );
  const home = (options) =>
    kit.phone(
      { isScrollable: true, ...options },
      parts.bar,
      kit.content(
        {},
        title(QUESTION),
        composer(),
        prompts,
        nudge,
        label("Recent chats", "See all"),
        chats,
      ),
    );
  return { chats, composer, home, nudge, prompts };
}

function oneSentence(kit, parts, { said, thread }) {
  return thread(
    {
      note: "One spoken sentence saves the person, the place and the talk. Best on the way home from an event.",
      title: "B: save by talking",
    },
    "Edsger Dijkstra",
    said("I met Edsger Dijkstra at the Prague meetup. He works on compilers."),
    "<div>Saved. I created Edsger and logged your talk.</div>",
    kit.card(
      parts.row(EDSGER, "Works on compilers"),
      parts.talk("🤝", "Prague meetup", "Networking event with Edsger", "Today"),
    ),
    "<div>Do you want to keep in touch with Edsger?</div>",
    box("prompts", "<span>Monthly</span><span>Quarterly</span><span>Not now</span>"),
  );
}

function outOfMessages(kit, parts, { chats, composer, nudge }) {
  return kit.phone(
    {
      isScrollable: true,
      note: "A free account gets here after 5 questions. Then the main part of this page is off for weeks.",
      title: "B: no messages left",
    },
    parts.bar,
    kit.content(
      {},
      title(QUESTION),
      composer({ hint: "5 new AI messages on February 1", isOff: true }),
      box("center", kit.button({ label: "Upgrade to Premium", tone: "outline" })),
      nudge,
      label("Recent chats", "See all"),
      chats,
    ),
    parts.floating,
  );
}

function desktop(kit, parts, { chats, composer, nudge, prompts }) {
  return kit.desktop(
    {
      note: "Closest to PostHog. The field has the focus when the page opens, so you can type at once.",
      title: "B: desktop",
    },
    parts.app(
      box("hero", `<h4>${QUESTION}</h4>`, composer(), prompts),
      box(
        "columns",
        box("group", label("Keep in touch"), nudge, label("Latest", "See all"), parts.latest),
        box("group wf-hide-narrow", label("Recent chats", "See all"), chats),
      ),
    ),
  );
}

function askSection(kit, parts, { ask, chat }) {
  return kit.section(
    "B. Ask first",
    "“I know what I want. Let me say it.” The chat is the page. A sentence can ask, save a person or log a talk. People to talk to are one line below it.",
    kit.row(oneSentence(kit, parts, chat), outOfMessages(kit, parts, ask)),
    desktop(kit, parts, ask),
  );
}

export { askSection, createAsk };

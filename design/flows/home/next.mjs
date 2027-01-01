/** Idea A, "Who is next": a short list of people, with a reason for each and a way to act. */
import { ADA, ALAN, BARBARA, box, DENNIS, DONALD, GRACE, label, NOTE, title } from "./parts.mjs";

const CHANNELS = ["Call", "Message", "Email"];

function createNext(kit, parts, chat) {
  const write = `<u class="home-link home-write">${kit.icon("Sparkles", { size: 18 })}Help me write</u>`;
  const done = kit.button({ icon: "Check", label: "Done", tone: "outline" });
  const opened = kit.card(
    box(
      "opened",
      box("who", parts.face(GRACE, 56), parts.text(GRACE.name, GRACE.headline)),
      parts.memory("☕ Coffee, 6 weeks ago", NOTE + write),
      parts.ways(CHANNELS),
      done,
    ),
  );
  const waiting = kit.card(
    parts.row(BARBARA, "You last talked in September", parts.open),
    parts.row(ALAN, "🎂 Birthday tomorrow", parts.open),
  );
  const later = [
    label("Later this month", "See all"),
    kit.card(
      parts.row(ADA, "🎂 Birthday on January 18", parts.open),
      parts.row(DENNIS, "Time to talk by January 22", parts.open),
    ),
  ].join("");
  const body = [title("Say hello to Grace", "3 people this week"), opened, waiting, later].join("");
  const home = (options) =>
    kit.phone(
      { isScrollable: true, ...options },
      parts.bar,
      kit.content({}, body, label("Latest"), parts.latest),
      chat.dock,
    );
  return { body, chat, home, later, write };
}

function afterDone(kit, parts, next) {
  return kit.phone(
    {
      isScrollable: true,
      note: "Done asks one thing. It opens with Call chosen if you called from the card.",
      title: "A: after Done",
    },
    parts.bar,
    kit.content({}, next.body),
    kit.modal(
      { icon: "Check", title: "How did you talk to Grace?" },
      parts.ways([...CHANNELS, "Coffee", "Meal", "Meeting"], "Call"),
      kit.field({
        label: "What do you want to remember? (optional)",
        value: '<span class="wf-dim">e.g. Starts a new job in May</span>',
      }),
      kit.buttonStack(
        { align: "center" },
        { icon: "Check", label: "Log interaction", tone: "primary" },
        { label: "Only mark as done", tone: "text" },
      ),
    ),
  );
}

function caughtUp(kit, parts, next) {
  return kit.phone(
    {
      isScrollable: true,
      note: "The list ends. That is the reward: no score and no streak.",
      title: "A: all done",
    },
    parts.bar,
    kit.content(
      {},
      box(
        "calm",
        kit.tile("HeartHandshake"),
        "<h4>You are in touch with everyone</h4>",
        "<p>Ada's birthday is next, on January 18.</p>",
      ),
      next.later,
      label("Latest"),
      parts.latest,
    ),
    next.chat.dock,
  );
}

function pickPeople(kit, parts) {
  const check = (isChecked) =>
    `<span class="home-check"${isChecked ? " data-checked" : ""}>${isChecked ? kit.icon("Check", { size: 16, stroke: 3 }) : ""}</span>`;
  const often = (text) => `<span class="home-often">${text}${kit.icon("ChevronDown")}</span>`;
  return kit.phone(
    {
      note: "People exist, but none has a frequency. Without this step, idea A stays empty.",
      title: "A: nobody chosen yet",
    },
    parts.bar,
    kit.content(
      {},
      title("Who do you want to stay close to?", "Pick a few. Home tells you when it is time."),
      kit.card(
        parts.row(GRACE, "Coffee, Nov 24", often("Monthly") + check(true)),
        parts.row(ADA, "Call, Dec 28", often("Quarterly") + check(true)),
        parts.row(DENNIS, "Coffee, yesterday", check(false)),
        parts.row(BARBARA, "Meeting, Sep 14", check(false)),
        parts.row(DONALD, "Added last week", check(false)),
      ),
      box(
        "center",
        kit.button({ icon: "HeartHandshake", label: "Keep in touch with 2", tone: "primary" }),
        kit.button({ icon: "Search", label: "Find someone else", tone: "text" }),
      ),
    ),
  );
}

function desktop(kit, parts, { chat, write }) {
  const list = box(
    "list",
    box(
      "stack",
      `<div data-active>${parts.row(GRACE, "You last talked 6 weeks ago")}</div>`,
      parts.row(BARBARA, "You last talked in September"),
      parts.row(ALAN, "🎂 Birthday tomorrow"),
    ),
    label("Later this month"),
    box(
      "stack",
      parts.row(ADA, "🎂 Birthday on January 18"),
      parts.row(DENNIS, "Time to talk by January 22"),
    ),
  );
  const pane = box(
    "pane wf-hide-narrow",
    box("who", parts.face(GRACE, 72), parts.text(GRACE.name, GRACE.headline)),
    parts.ways(CHANNELS),
    label("Last time"),
    parts.memory("☕ Coffee, November 24", NOTE + write),
    parts.memory("📞 Call, October 20", "Back from the fleet. Likes to be called in the morning."),
    box("end", kit.button({ icon: "Check", label: "Done", tone: "outline" })),
  );
  return kit.desktop(
    {
      note: "The field moves to the top, and the open card becomes the right side. Arrow keys move through the list, and Enter opens the person.",
      title: "A: desktop",
    },
    parts.app(
      chat.header,
      title("Say hello to Grace", "3 people this week"),
      box("split", list, pane),
      label("Latest", "See all"),
      parts.latest,
    ),
  );
}

function nextSection(kit, parts, next) {
  return kit.section(
    "A. Who is next",
    "“I have five minutes. Who should I talk to, and about what?” Keep in touch and important dates become one short list. The first person is open, with the last conversation as a reason to write. Help me write puts a question about Grace in the chat, and you decide to send it.",
    kit.row(afterDone(kit, parts, next), caughtUp(kit, parts, next), pickPeople(kit, parts)),
    desktop(kit, parts, next),
  );
}

export { createNext, nextSection };

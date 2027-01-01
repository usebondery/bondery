/** Three ideas for the home page, phone first. Each one starts from another job of the user. */
import { askSection, createAsk } from "./home/ask.mjs";
import { chatSection, createChat } from "./home/chat.mjs";
import { createNext, nextSection } from "./home/next.mjs";
import { createParts } from "./home/parts.mjs";
import { compareSection, glanceSection, stateSection } from "./home/states.mjs";
import { styles as homeStyles } from "./home/styles.mjs";
import { createWeek, weekSection } from "./home/week.mjs";
import { defs, styles as drawingStyles } from "./missing/drawings.mjs";

export const title = "Home: three ideas";
export const status = "proposed";

export function render(kit) {
  const parts = createParts(kit);
  const chat = createChat(kit, parts);
  const ideas = {
    ask: createAsk(kit, parts),
    chat,
    next: createNext(kit, parts, chat),
    week: createWeek(kit, parts, chat),
  };
  return [
    defs,
    glanceSection(kit, ideas),
    compareSection(kit),
    chatSection(kit, parts, chat),
    nextSection(kit, parts, ideas.next),
    askSection(kit, parts, ideas),
    weekSection(kit, parts, ideas.week),
    stateSection(kit, parts, ideas),
  ];
}

export const styles = `${drawingStyles}${homeStyles}`;

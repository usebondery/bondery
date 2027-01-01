/** Connect an AI assistant over MCP: choose one, follow its steps, see that it works. */
import { desktopSection } from "./mcp-setup/desktop.mjs";
import { createParts } from "./mcp-setup/parts.mjs";
import { phoneSections } from "./mcp-setup/phone.mjs";

function decisions(kit) {
  return kit.section(
    "Why it works this way",
    "",
    kit.bullets(
      "<b>One assistant, one screen, one main button.</b> Today four buttons look the same and do three different things.",
      "<b>A phone says what a phone cannot do.</b> ChatGPT takes custom servers only in a browser on a computer, and Hermes only in its desktop app. Today the ChatGPT button leads to a dead end.",
      "<b>The order never changes.</b> A row that needs a computer keeps its place and says so. The same rule as the login buttons.",
      "<b>Bondery sees the connection.</b> The list of connected assistants already has it, so the person does not have to check.",
      "<b>It ends with a question to ask.</b> With no people in Bondery the first answer is empty, so then it ends with the import.",
      "<b>“MCP” shows only where it helps.</b> It is in the name of a menu in another app, never in the list or the title.",
      "<b>Cursor is not in the list.</b> Our docs say that its tools do not run yet. The page text of today still names it.",
      "<b>Desktop adds no screens.</b> The list and the steps are the two phone screens, side by side.",
    ),
  );
}

export const title = "Connect an AI assistant";
export const status = "proposed";

export function render(kit) {
  const parts = createParts(kit);
  return [
    ...phoneSections.map((section) => section(kit, parts)),
    desktopSection(kit, parts),
    decisions(kit),
  ];
}

export { styles } from "./mcp-setup/styles.mjs";

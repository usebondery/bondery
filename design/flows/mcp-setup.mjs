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
      "<b>It ends with something to ask, that works.</b> The access level and an empty Bondery change the question and the main button.",
      "<b>Self-hosted is not hosted.</b> It has its own link, no Claude plugin, and sometimes an address that Claude cannot reach.",
      "<b>The page says “using MCP” once, in the description.</b> The steps use it only when another app has it in the name of a menu.",
      "<b>Cursor is not in the list.</b> Our docs say that its tools do not run yet. The page text of today still names it.",
      "<b>Desktop adds no screens.</b> The list and the steps are the two phone screens, side by side.",
    ),
  );
}

function detection(kit) {
  return kit.section(
    "How Bondery knows that it is connected",
    "Approve saves a consent: which app, which access, and when. The list of connected assistants already reads it.",
    kit.bullets(
      "<b>Which assistant:</b> the web address in the app’s ID, such as claude.ai. An app chooses its own name, so the name never counts. An address that we don’t know is “Another assistant”.",
      "<b>First connection:</b> a consent that was not in the list when the person left.",
      "<b>Connected again:</b> the same consent gets new access and a new date. The date is not in the list yet, so the API has to add it.",
      "<b>Read only or Full access:</b> the consent has the write permission or not. The page already has this check for its labels.",
      "<b>Deny leaves no trace.</b> The screen keeps waiting, and after two minutes it shows the usual reasons.",
      "<b>The limit:</b> it proves that the person approved, not that the assistant has used Bondery.",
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
    detection(kit),
    decisions(kit),
  ];
}

export { styles } from "./mcp-setup/styles.mjs";

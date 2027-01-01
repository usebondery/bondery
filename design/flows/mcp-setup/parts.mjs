/** The assistants, and the parts that the phone and the desktop share. */
import { readFileSync } from "node:fs";

const BRANDS_DIR = new URL("../../../packages/branding/src/assets/brands/", import.meta.url);

const MCP_URL = "https://api.usebondery.com/mcp";
const SELF_HOSTED_URL = "https://crm.example.com/mcp";
const ABOUT = "Ask Claude, ChatGPT and others about your people using MCP.";
const ASK_READ = "Who should I catch up with this week?";
const ASK_FULL = "I met someone today. Save them in Bondery.";
const PASTE = "Paste one link";
const COMPUTER = "Set up on a computer";

/** The order on every screen. `phone` and `desktop` are the second line of the row. */
const ASSISTANTS = [
  { desktop: "Install the plugin", logo: "anthropic", name: "Claude", phone: "Install the plugin" },
  { desktop: PASTE, logo: "openai", name: "ChatGPT", phone: COMPUTER },
  { desktop: PASTE, logo: "grok", name: "Grok", phone: PASTE },
  { desktop: "Opens the desktop app", logo: "hermes", name: "Hermes", phone: COMPUTER },
  {
    desktop: "Any app that supports MCP",
    name: "Another assistant",
    phone: "Any app that supports MCP",
  },
];

const box = (name, ...content) => `<div class="mcp-${name}">${content.flat().join("")}</div>`;

function createParts(kit) {
  const svgUrl = (name) => {
    const svg = readFileSync(new URL(`${name}.svg`, BRANDS_DIR)).toString("base64");
    return `data:image/svg+xml;base64,${svg}`;
  };
  /** Claude keeps its color. The other logos have one color, so they take the color of the text. */
  const logo = (name) => {
    if (!name) {
      return `<span class="mcp-logo">${kit.icon("Sparkles", { size: 26 })}</span>`;
    }
    return name === "anthropic"
      ? `<img class="mcp-logo" alt="" src="${svgUrl(name)}">`
      : `<span class="mcp-logo mcp-mono" style="--mcp-logo:url(${svgUrl(name)})"></span>`;
  };
  const access = (text) => `<span class="mcp-access">${text}</span>`;
  const list = ({ active, connected = [], device = "phone" } = {}) =>
    box(
      "list",
      ASSISTANTS.map((assistant) => {
        // Once it is connected, how to set it up no longer matters, so the check takes that line.
        const line = connected.includes(assistant.name)
          ? `<span class="mcp-done">${kit.icon("Check", { size: 16, stroke: 2.6 })}Connected</span>`
          : `<p>${assistant[device]}</p>`;
        return `<div class="mcp-row"${assistant.name === active ? " data-active" : ""}>${logo(assistant.logo)}<div><b>${assistant.name}</b>${line}</div><span class="wf-dim">${kit.icon("ChevronRight")}</span></div>`;
      }),
    );
  const art = (connect, size = 96) => box("art", kit.connectArt({ ...connect, size }));
  /** The markup of `NumberedSteps` in `@bondery/mantine-next`. Its stylesheet is in `styles.mjs`. */
  const steps = (...items) => {
    const step = (marker, body) =>
      `<li class="numberedStep"><div class="mcp-step"><span class="mcp-marker">${marker}</span><div class="numberedStepBody">${body}</div></div></li>`;
    const rows = items.map((item, index) => step(index + 1, item));
    const help = step(
      kit.icon("QuestionMark", { size: 16 }),
      "<p>More questions? <u>See our docs</u></p>",
    );
    return `<ol class="numberedSteps" data-size="sm">${rows.join("")}${help}</ol>`;
  };
  const copyField = ({ error, url = MCP_URL } = {}) => {
    const remark = error ? `<em>${error}</em>` : "";
    return `<div class="mcp-copy"${error ? " data-error" : ""}><div><code>${url}</code><span>${kit.icon("Copy", { size: 18 })}Copy</span></div>${remark}</div>`;
  };
  const message = (title, text) => box("message", `<h4>${title}</h4>`, `<p>${text}</p>`);
  const question = (text) => box("question", "<small>Ask this first</small>", `<b>“${text}”</b>`);
  const connectedRow = ({ detail, level, logo: mark, name }) =>
    `<div class="mcp-row">${logo(mark)}<div><b>${name}</b><p>${detail}</p>${access(level)}</div><span class="wf-dim">${kit.icon("DotsVertical")}</span></div>`;

  return { art, connectedRow, copyField, list, logo, message, question, steps };
}

/** The steps of one assistant, one sentence each, as in the import dialogs. */
function createSteps(parts) {
  const copy = (options) => `<p>Copy your Bondery link.</p>${parts.copyField(options)}`;
  const approve = (name) => `<p>Sign in to Bondery, choose what ${name} can do, and approve.</p>`;
  return {
    another: () =>
      parts.steps(
        copy(),
        "<p>In your assistant, look for <b>Connectors</b> or <b>MCP servers</b>, and paste the link. You don’t need a key.</p>",
        approve("it"),
      ),
    chatgpt: () =>
      parts.steps(
        copy(),
        "<p>In ChatGPT, select the plus button, then <b>Add custom MCP server</b>. Paste the link as the server URL.</p>",
        approve("ChatGPT"),
      ),
    claude: () =>
      parts.steps(
        "<p>Open Claude and install the Bondery plugin.</p>",
        "<p>In Claude, open <b>Connectors</b> and tap <b>Connect</b> next to Bondery.</p>",
        approve("Claude"),
      ),
    claudeSelfHosted: () =>
      parts.steps(
        copy({ url: SELF_HOSTED_URL }),
        "<p>In Claude, open <b>Connectors</b>, tap <b>Add</b>, then <b>Add custom connector</b>. Paste the link.</p>",
        "<p>Tap <b>Connect</b>, sign in to Bondery, and approve.</p>",
      ),
    grok: (options) =>
      parts.steps(
        copy(options),
        "<p>In Grok, tap <b>New Connector</b>, then <b>Custom</b>. Paste the link.</p>",
        approve("Grok"),
      ),
  };
}

/** What the connected screen says. `access` comes from the scopes of the consent. */
function describeConnection({ access, hasPeople = true, name }) {
  if (access === "full") {
    return {
      asks: [ASK_FULL],
      text: hasPeople
        ? "It can search your people, and add or change them."
        : "It can add people for you. Start with one, or import everyone you know.",
    };
  }
  return hasPeople
    ? {
        asks: [ASK_READ],
        text: "It can search and read your people. To let it save too, connect again and choose Full access.",
      }
    : {
        asks: [],
        text: `Bondery has no people yet, so ${name} has nobody to find. Add them first.`,
      };
}

export { ABOUT, box, createParts, createSteps, describeConnection, MCP_URL };

/** The assistants, and the parts that the phone and the desktop share. */
import { readFileSync } from "node:fs";

const BRANDS_DIR = new URL("../../../packages/branding/src/assets/brands/", import.meta.url);

const MCP_URL = "https://api.usebondery.com/mcp";
const QUESTION = "Who should I catch up with this week?";
const PASTE = "Paste one link";
const COMPUTER = "Set up on a computer";

/** The order on every screen. `phone` and `desktop` are the second line of the row. */
const ASSISTANTS = [
  { desktop: "Install the plugin", logo: "anthropic", name: "Claude", phone: "Install the plugin" },
  { desktop: PASTE, logo: "openai", name: "ChatGPT", phone: COMPUTER },
  { desktop: PASTE, logo: "grok", name: "Grok", phone: PASTE },
  { desktop: "Opens the desktop app", logo: "hermes", name: "Hermes", phone: COMPUTER },
  {
    desktop: "Use it in any other app",
    name: "Another assistant",
    phone: "Use it in any other app",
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
        const isConnected = connected.includes(assistant.name);
        const end = isConnected
          ? `<span class="mcp-done">${kit.icon("Check", { size: 16, stroke: 2.6 })}Connected</span>`
          : "";
        return `<div class="mcp-row"${assistant.name === active ? " data-active" : ""}>${logo(assistant.logo)}<div><b>${assistant.name}</b><p>${assistant[device]}</p></div>${end}<span class="wf-dim">${kit.icon("ChevronRight")}</span></div>`;
      }),
    );
  const art = (connect, size = 96) => box("art", kit.connectArt({ ...connect, size }));
  const steps = (...items) => {
    const rows = items.map((item) => `<li><div>${item}</div></li>`);
    return `<ol class="mcp-steps">${rows.join("")}</ol>`;
  };
  const copyField = ({ error, label = "Bondery link" } = {}) => {
    const remark = error ? `<em>${error}</em>` : "";
    return `<div class="mcp-copy"${error ? " data-error" : ""}><small>${label}</small><div><code>${MCP_URL}</code><span>${kit.icon("Copy", { size: 18 })}Copy</span></div>${remark}</div>`;
  };
  const message = (title, text) => box("message", `<h4>${title}</h4>`, `<p>${text}</p>`);
  const question = () => box("question", "<small>Ask this first</small>", `<b>“${QUESTION}”</b>`);
  const connectedRow = ({ detail, level, logo: mark, name }) =>
    `<div class="mcp-row">${logo(mark)}<div><b>${name}</b><p>${detail}</p>${access(level)}</div><span class="wf-dim">${kit.icon("DotsVertical")}</span></div>`;

  return { art, connectedRow, copyField, list, logo, message, question, steps };
}

/** The steps of one assistant. */
function createSteps(parts) {
  return {
    chatgpt: () =>
      parts.steps(
        `<b>Copy your link</b>${parts.copyField()}`,
        "<b>Add it in ChatGPT</b><p>Select the plus button, then <b>Add custom MCP server</b>. Paste the link as the server URL.</p>",
        "<b>Sign in to Bondery</b><p>Choose what ChatGPT can do, and approve.</p>",
      ),
    claude: () =>
      parts.steps(
        "<b>Install Bondery in Claude</b><p>The button below opens the right page.</p>",
        "<b>Tap Connect</b><p>It is in Claude under <b>Connectors</b>, next to Bondery.</p>",
        "<b>Sign in to Bondery</b><p>Choose what Claude can do, and approve.</p>",
      ),
    claudeSelfHosted: () =>
      parts.steps(
        `<b>Copy your link</b>${parts.copyField()}`,
        "<b>Add it in Claude</b><p>Open <b>Connectors</b>, tap <b>Add</b>, then <b>Add custom connector</b>. Paste the link.</p>",
        "<b>Sign in to Bondery</b><p>Tap <b>Connect</b>, choose what Claude can do, and approve.</p>",
      ),
    grok: (options) =>
      parts.steps(
        `<b>Copy your link</b>${parts.copyField(options)}`,
        "<b>Add it in Grok</b><p>Tap <b>New Connector</b>, then <b>Custom</b>. Paste the link.</p>",
        "<b>Sign in to Bondery</b><p>Choose what Grok can do, and approve.</p>",
      ),
  };
}

export { box, createParts, createSteps, MCP_URL };

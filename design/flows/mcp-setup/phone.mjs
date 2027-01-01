/** The phone screens, in the order in which a person sees them. */
import { ABOUT, box, createSteps, describeConnection, MCP_URL } from "./parts.mjs";

const PAGE = "Two-way connections";
const ADD = "Connect an assistant";
const CLAUDE = { app: "anthropic" };
const BACK = { label: "Back" };

const primary = (label, icon) => ({ icon, label, tone: "primary" });

function createSheet(kit) {
  return (screen, title, body, ...buttons) =>
    kit.phone(
      screen,
      kit.topBar({ hasBack: true, title: PAGE }),
      kit.modal(
        { icon: "Sparkles", title },
        ...body,
        buttons.length > 0 && kit.buttonStack({ align: "center", isFooter: true }, ...buttons),
      ),
    );
}

function pageSection(kit, parts) {
  const page = (screen, hint, ...rows) =>
    kit.phone(
      { height: 560, ...screen },
      kit.topBar({ hasBack: true, title: PAGE }),
      kit.content(
        {},
        box("group", "<b>AI assistants</b>", `<p>${ABOUT}</p>`),
        kit.button({ icon: "Plus", label: ADD, tone: "outline" }),
        kit.card(...rows),
        hint,
      ),
    );
  return kit.section(
    "1. The settings page",
    "The list and its three dots stay. The button says what happens, and the empty card says why.",
    kit.row(
      page(
        { note: "An example, not “No clients connected yet”.", title: "Nothing connected" },
        "",
        box(
          "empty",
          kit.icon("MessageCircle", { size: 30 }),
          "<b>“Who do I know in Berlin?”</b>",
          "<p>Connect an assistant, and ask it there.</p>",
        ),
      ),
      page(
        { note: "The access level stays in view.", title: "Two connected" },
        "",
        parts.connectedRow({
          detail: "Connected 1 Jan 2027",
          level: "Full access",
          logo: "anthropic",
          name: "Claude",
        }),
        parts.connectedRow({
          detail: "Connected 28 Dec 2026",
          level: "Read only",
          logo: "grok",
          name: "Grok",
        }),
      ),
      page(
        { note: "The button still works.", title: "The list did not load" },
        "",
        box(
          "empty",
          "<b>Couldn’t load your assistants</b>",
          "<p>Check your connection, then try again.</p>",
          kit.button({ icon: "Refresh", label: "Retry" }),
        ),
      ),
    ),
  );
}

function chooseSection(kit, parts) {
  const sheet = createSheet(kit);
  const today = ["Claude", "ChatGPT", "Grok", "Hermes"].map(
    (name) => `<span${name === "Hermes" ? " data-off" : ""}>Add to ${name}</span>`,
  );
  const pick = (screen, options) => sheet(screen, ADD, [`<p>${ABOUT}</p>`, parts.list(options)]);
  return kit.section(
    "2. Choose your assistant",
    "One tap per row. The second line says what comes next, before the tap.",
    kit.row(
      sheet(
        { note: "Four equal buttons. ChatGPT leads nowhere on a phone.", title: "Today" },
        "Add assistant",
        [
          "<p>Install the Bondery plugin in Claude, or copy the MCP URL into the client.</p>",
          "<b>Add to your assistant</b>",
          box("today", today),
          `<div class="wf-field"><span>MCP URL</span><div class="wf-input"><code>${MCP_URL}</code></div></div>`,
          "<p><u>Learn more about connecting MCP clients in our docs</u></p>",
        ],
        { label: "Close" },
      ),
      pick({ note: "Big rows for one thumb. X closes it.", title: "New" }),
      pick(
        {
          note: "A check for each kind with at least one connection.",
          theme: "dark",
          title: "Dark, two kinds connected",
        },
        { connected: ["Claude", "Another assistant"] },
      ),
      pick(
        {
          note: "The check takes the second line, so no name breaks.",
          title: "Small phone, 320px",
          width: 320,
        },
        { connected: ["Claude", "Another assistant"] },
      ),
    ),
  );
}

function stepsSection(kit, parts) {
  const sheet = createSheet(kit);
  const steps = createSteps(parts);
  return kit.section(
    "3. One assistant, one screen",
    "Three steps and one main button. The button does step 1, then opens the assistant.",
    kit.row(
      sheet(
        { note: "No link to copy.", title: "Claude" },
        "Connect Claude",
        [parts.art(CLAUDE), steps.claude()],
        primary("Open Claude", "ExternalLink"),
        BACK,
      ),
      sheet(
        { note: "One button copies and opens.", title: "Grok" },
        "Connect Grok",
        [parts.art({ app: "grok" }), steps.grok()],
        primary("Copy link and open Grok", "Copy"),
        BACK,
      ),
      sheet(
        { note: "The same screen for Hermes.", title: "ChatGPT needs a computer" },
        "Connect ChatGPT",
        [
          parts.art({ app: "openai" }),
          parts.message(
            "Continue on your computer",
            "ChatGPT can add Bondery only in a browser on a computer. Send yourself the link, and it opens at this step.",
          ),
        ],
        primary("Send the link", "Share2"),
        { icon: "Copy", label: "Copy the link" },
        BACK,
      ),
      sheet(
        { note: "The word MCP helps here, to find the right menu.", title: "Another assistant" },
        "Another assistant",
        [parts.art({}), steps.another()],
        primary("Copy link", "Copy"),
        BACK,
      ),
      sheet(
        {
          note: "The directory knows only hosted Bondery. Today’s button ignores that.",
          title: "Claude, self-hosted",
        },
        "Connect Claude",
        [parts.art(CLAUDE), steps.claudeSelfHosted()],
        primary("Copy link and open Claude", "Copy"),
        BACK,
      ),
      sheet(
        {
          note: "Same for ChatGPT and Grok. They connect from the internet, not from the phone.",
          title: "Self-hosted, private address",
        },
        "Connect Claude",
        [
          parts.art({ ...CLAUDE, state: "failed" }),
          parts.message(
            "Claude can’t reach your Bondery",
            "Its address works only in your own network. Give Bondery a public HTTPS address, then connect again.",
          ),
          box("address", "<code>http://192.168.1.20:3000/mcp</code>"),
        ],
        primary("Read the guide", "Book"),
        BACK,
      ),
      sheet(
        { note: "Grok does not open, so the message stays in view.", title: "The copy failed" },
        "Connect Grok",
        [
          parts.art({ app: "grok" }),
          steps.grok({ error: "Couldn’t copy. Press and hold the link to copy it." }),
        ],
        primary("Open Grok", "ExternalLink"),
        BACK,
      ),
    ),
  );
}

/** The consent page of today. */
function approveScreen(kit) {
  return kit.phone(
    { note: "Exists today. No change.", title: "Approve" },
    kit.brandPanel({ visual: kit.connectArt({ ...CLAUDE, size: 104 }) }),
    kit.sheet(
      {},
      kit.heading("Connect Claude?", "Claude wants to use this Bondery account."),
      kit.accountCard({ email: "ada@example.com", initials: "AL", name: "Ada Lovelace" }),
      kit.option({
        isSelected: true,
        text: "Search and read your contacts and their data.",
        title: "Read only",
      }),
      kit.option({
        text: "Also create, update, and delete contacts and their data.",
        title: "Full access",
      }),
      kit.buttonStack({ align: "center", isFooter: true }, primary("Approve", "Check"), {
        icon: "X",
        label: "Deny",
      }),
    ),
  );
}

function waitSection(kit, parts) {
  const sheet = createSheet(kit);
  return kit.section(
    "4. Approve, and wait",
    "Bondery waits while the person is in the other app, and looks again when they come back.",
    kit.row(
      approveScreen(kit),
      sheet(
        {
          note: "It looks every 5 seconds, and at once when the person comes back.",
          title: "Waiting",
        },
        "Connect Claude",
        [
          parts.art(CLAUDE),
          kit.spinner(36),
          parts.message(
            "Waiting for Claude…",
            "Finish the steps in Claude. This screen changes when it is connected.",
          ),
        ],
        { icon: "ExternalLink", label: "Open Claude again" },
        BACK,
      ),
      sheet(
        { note: "After two minutes. It still looks for the connection.", title: "It takes long" },
        "Connect Claude",
        [
          parts.art(CLAUDE),
          parts.message("Not connected yet", "These are the usual reasons."),
          box(
            "reasons",
            "<p><b>Connect is a second step.</b> After the install, tap Connect next to Bondery.</p>",
            "<p><b>Claude asks for an OAuth client.</b> Choose “Use Claude’s published identity”.</p>",
            "<p><b>It is a work account.</b> An owner has to add Bondery first.</p>",
          ),
        ],
        primary("Open Claude again", "ExternalLink"),
        { icon: "Book", label: "Read the guide" },
        BACK,
      ),
    ),
  );
}

function connectedSection(kit, parts) {
  const sheet = createSheet(kit);
  const connected = (screen, access, ...buttons) => {
    const { asks, text } = describeConnection({ name: "Claude", ...access });
    return sheet(
      screen,
      "Connect Claude",
      [
        parts.art({ ...CLAUDE, state: "connected" }),
        parts.message("Claude is connected", text),
        ...asks.map((ask) => parts.question(ask)),
      ],
      ...buttons,
    );
  };
  const open = primary("Copy and open Claude", "Copy");
  const done = { label: "Done" };
  const importPeople = { icon: "FileImport", label: "Import contacts" };
  return kit.section(
    "5. Connected: the access level picks the words",
    "Bondery knows what the person allowed, and if there are people yet. Both change the text, the question and the main button.",
    kit.row(
      connected(
        { note: "A question that only reads.", title: "Read only" },
        { access: "read" },
        open,
        done,
      ),
      connected(
        { note: "A request that saves.", title: "Full access" },
        { access: "full" },
        open,
        done,
      ),
      connected(
        {
          note: "From a checked row in the list.",
          theme: "dark",
          title: "Opened again, read only",
        },
        { access: "read" },
        open,
        { icon: "Refresh", label: "Connect again" },
        BACK,
      ),
      connected(
        { note: "A question would find nobody.", title: "Read only, no people yet" },
        { access: "read", hasPeople: false },
        { ...importPeople, tone: "primary" },
        done,
      ),
      connected(
        { note: "The assistant can add the first one.", title: "Full access, no people yet" },
        { access: "full", hasPeople: false },
        open,
        importPeople,
        done,
      ),
    ),
  );
}

export const phoneSections = [
  pageSection,
  chooseSection,
  stepsSection,
  waitSection,
  connectedSection,
];

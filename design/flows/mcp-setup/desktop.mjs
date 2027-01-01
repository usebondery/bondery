/** The same dialog on a computer: the list and the steps side by side. */
import { ABOUT, box, createSteps, describeConnection } from "./parts.mjs";

const TITLE = "Connect an assistant";

export function desktopSection(kit, parts) {
  const steps = createSteps(parts);
  const full = describeConnection({ access: "full", name: "ChatGPT" });
  const dialog = (screen, { active, connected }, body, ...buttons) =>
    kit.desktop(
      screen,
      box(
        "page",
        box(
          "dialog",
          `<div class="wf-modal-title">${kit.icon("Sparkles", { size: 22 })}${TITLE}${kit.icon("X", { size: 20 })}</div>`,
          `<p>${ABOUT}</p>`,
          box(
            "panes",
            `<div class="wf-hide-narrow">${parts.list({ active, connected, device: "desktop" })}</div>`,
            box("pane", body, box("footer", buttons.map(kit.button))),
          ),
        ),
      ),
    );
  return kit.section(
    "6. Desktop: both screens at once",
    "The list stays on the left, so changing your mind is one click and there is no Back. Below 768px it is the phone sheet.",
    dialog(
      {
        note: "Also the page that the link from the phone opens, with ChatGPT chosen.",
        title: "ChatGPT",
      },
      { active: "ChatGPT" },
      [
        "<h4>Connect ChatGPT</h4>",
        steps.chatgpt(),
        `<p class="wf-fine">Some ChatGPT plans don’t allow custom servers. On a work account, an admin may have to allow them.</p>`,
      ],
      { icon: "Copy", label: "Copy link and open ChatGPT", tone: "primary" },
    ),
    dialog(
      { note: "ChatGPT is open in the other tab.", title: "Waiting" },
      { active: "ChatGPT" },
      [
        parts.art({ app: "openai" }, 110),
        kit.spinner(36),
        parts.message(
          "Waiting for ChatGPT…",
          "Finish the steps in the other tab. This changes when it is connected.",
        ),
      ],
      { label: "Show the steps" },
      { icon: "ExternalLink", label: "Open ChatGPT again" },
    ),
    dialog(
      {
        note: "With Full access. The list shows a check for each kind that is connected.",
        theme: "dark",
        title: "Connected, dark",
      },
      { active: "ChatGPT", connected: ["ChatGPT", "Claude"] },
      [
        parts.art({ app: "openai", state: "connected" }, 110),
        parts.message("ChatGPT is connected", full.text),
        ...full.asks.map((ask) => parts.question(ask)),
      ],
      { label: "Done" },
      { icon: "Copy", label: "Copy and open ChatGPT", tone: "primary" },
    ),
  );
}

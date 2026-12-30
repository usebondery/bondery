/** Three ways to show the app and Bondery on the connect page. The page itself is in login.mjs. */
import { badge, line, merge } from "./connect/marks.mjs";

const ACCOUNT = "<b>ada@example.com</b>";
const CLAUDE = "anthropic";
const SMALL = 0.62;
const LARGE = 1.3;
const OTHER_APPS = [
  { app: "openai", name: "ChatGPT" },
  { app: "cursor", name: "Cursor" },
  { app: "google-gemini", name: "Gemini" },
  { app: undefined, name: "Unknown app" },
];
const STATES = [
  { name: "1. Asks", state: "idle" },
  { name: "2. Connects", state: "connecting" },
  { name: "3. Connected", state: "done" },
  { name: "It failed", state: "failed" },
];
const VARIANTS = [
  {
    draw: line,
    lead: "Two equal tiles and a line. Dots run along it while Bondery connects. Then the line closes, and the middle turns into a green check.",
    name: "A. The line",
    note: "Two sides, one link between them.",
  },
  {
    draw: merge,
    lead: "Two tiles lean on each other. They step back, meet in the middle and become one green tile.",
    name: "B. The merge",
    note: "The most lively one.",
  },
  {
    draw: badge,
    lead: "The app is large, and Bondery is a badge on it. A ring turns around the badge, and then the badge becomes the check.",
    name: "C. The badge",
    note: "The calmest one. The logo is the largest.",
  },
];

export const title = "Connect page: three ways to show the connection";
export const status = "proposed";

export function render(kit) {
  const shelf = (items) => {
    const cells = items.map(({ drawing, name }) => `<div>${drawing}<small>${name}</small></div>`);
    return `<div class="cn-shelf">${cells.join("")}</div>`;
  };
  const before = [
    kit.heading("Connect Claude?", `Claude wants to use the Bondery account ${ACCOUNT}.`),
    kit.option({
      isSelected: true,
      text: "Search and read your contacts and their data.",
      title: "Read only",
    }),
    kit.option({
      text: "Also create, update, and delete contacts and their data.",
      title: "Full access",
    }),
    kit.buttonStack(
      { align: "center", isFooter: true },
      { icon: "Check", label: "Approve", tone: "primary" },
      { icon: "X", label: "Deny" },
    ),
  ].join("");
  const after = kit.heading("Claude is connected", "You can go back to Claude now.");
  const layers = `<div class="cn-layers"><div class="cn-before">${before}</div><div class="cn-after">${after}</div></div>`;

  return [
    kit.section(
      "1. All three, live",
      "They play again every few seconds: the question, the wait after Approve, and the result.",
      kit.row(
        ...VARIANTS.map(({ draw, name, note }) =>
          kit.phone(
            { note, title: name },
            kit.brandPanel({ visual: draw(kit, { app: CLAUDE }) }),
            kit.sheet({}, layers),
          ),
        ),
      ),
    ),
    ...VARIANTS.map(({ draw, lead, name }, index) =>
      kit.section(
        `${index + 2}. ${name}`,
        lead,
        shelf(
          STATES.map(({ name: stateName, state }) => ({
            drawing: draw(kit, { app: CLAUDE, state }),
            name: stateName,
          })),
        ),
        shelf(
          OTHER_APPS.map(({ app, name: appName }) => ({
            drawing: draw(kit, { app, state: "idle" }),
            name: appName,
          })),
        ),
      ),
    ),
    kit.section(
      "5. Small and large",
      "The small size is for the page with the localhost warning. The large size is for desktop.",
      shelf(
        VARIANTS.map(({ draw, name }) => ({
          drawing: draw(kit, { app: "cursor", size: SMALL, state: "idle" }),
          name,
        })),
      ),
      ...VARIANTS.map(({ draw, name }) =>
        kit.desktop(
          { title: name },
          kit.split(kit.brandPanel({ visual: draw(kit, { app: CLAUDE, size: LARGE }) }), layers),
        ),
      ),
    ),
    kit.section(
      "6. What happens after Approve",
      "",
      kit.bullets(
        "Most apps take you back at once. The check shows for less than a second, and then the browser leaves.",
        "Apps on your computer, such as Cursor, open beside the browser. The page then stays, and today nothing says that it worked. The check and “Claude is connected” fix that.",
        "With reduced motion switched on, the check appears without movement.",
      ),
    ),
  ];
}

export { styles } from "./connect/styles.mjs";

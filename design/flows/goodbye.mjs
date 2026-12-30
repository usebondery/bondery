/** The page after a person deletes their account. */
import { defs, scene, styles as sceneStyles } from "./goodbye/scenes.mjs";

const HEADING = "Your account is deleted";
const TEXT =
  "Your contacts and notes are gone too. Thank you for the time with us, and safe travels.";
const OPTIONS = [
  {
    name: "horizon",
    note: "We stand behind the person who stays. The train gets small on the horizon.",
    title: "A. To the horizon",
  },
  {
    name: "platform",
    note: "The train leaves to the right, with a friend who waves in the window.",
    title: "B. On the platform",
  },
  {
    name: "avatar",
    note: "The account icon waves, lifts off and leaves its outline.",
    title: "C. The account icon",
  },
];
const MOMENTS = [
  ["Start", 0],
  ["0.8 s", 800],
  ["1.6 s", 1600],
  ["2.2 s", 2200],
  ["End", 3000],
];

export const title = "Goodbye: after you delete your account";
export const status = "proposed";

export function render(kit) {
  const form = [
    kit.heading(HEADING, TEXT),
    kit.buttonStack(
      { align: "center" },
      { icon: "ArrowLeft", label: "Back to login", tone: "primary" },
    ),
  ].join("");
  const phone = ({ name, ...screen }) =>
    kit.phone(
      { height: 640, ...screen },
      kit.brandPanel({ visual: scene(name) }),
      kit.sheet({}, form),
    );

  return [
    defs,
    kit.section(
      "1. Three scenes",
      "Today you land on the login page and nothing says that the account is gone.",
      kit.row(...OPTIONS.map(phone)),
    ),
    kit.section(
      "2. Moment by moment",
      "Each one plays once and then rests. The button works from the start.",
      ...OPTIONS.flatMap(({ name, title: option }) => [
        kit.label(option),
        kit.strip(
          ...MOMENTS.map(
            ([moment, at]) => scene(name, { at, height: name === "platform" ? 56 : 84 }) + moment,
          ),
        ),
      ]),
    ),
    kit.section(
      "3. Desktop and dark theme",
      "With A, the one we recommend.",
      kit.desktop(
        { title: "Desktop" },
        kit.split(kit.brandPanel({ visual: scene("horizon", { height: 168 }) }), form),
      ),
      kit.row(
        phone({
          name: "horizon",
          note: "The panel stays purple.",
          theme: "dark",
          title: "Dark theme",
        }),
      ),
    ),
    kit.section(
      "4. How it behaves",
      "",
      kit.bullets(
        "The page opens only after the deletion worked. If it fails, you stay in Settings with the usual error.",
        "It has an address of its own, so a refresh shows it again. A person who is logged in goes to Home.",
        "The browser’s Back button does not return to the deleted account.",
        "With reduced motion switched on, the last picture shows at once.",
      ),
    ),
  ];
}

export const styles = sceneStyles;

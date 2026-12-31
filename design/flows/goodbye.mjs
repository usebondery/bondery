/** The page after a person deletes their account. */
import { defs, scene, styles as sceneStyles } from "./goodbye/scenes.mjs";

const HEADING = "Your account is deleted";
const TEXT =
  "Your contacts and notes are gone too. Thank you for your time with us. If you come back one day, we’ll write you a new name tag.";
const MOMENTS = [
  ["Start", 0],
  ["0.8 s", 800],
  ["1.4 s", 1400],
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
  const phone = (screen) =>
    kit.phone({ height: 640, ...screen }, kit.brandPanel({ visual: scene() }), kit.sheet({}, form));

  return [
    defs,
    kit.section(
      "1. The name tag",
      "The name goes away letter by letter. The empty tag swings once and hangs still.",
      kit.row(
        phone({ note: "The same tag is the icon of the email about it.", title: "Phone" }),
        phone({ note: "The panel stays purple.", theme: "dark", title: "Dark theme" }),
      ),
    ),
    kit.section(
      "2. Moment by moment",
      "It plays once, in 3 seconds. The button works from the start.",
      kit.strip(...MOMENTS.map(([moment, at]) => scene({ at, size: 92 }) + moment)),
    ),
    kit.section(
      "3. Desktop",
      "",
      kit.desktop(
        { title: "Desktop" },
        kit.split(kit.brandPanel({ visual: scene({ size: 168 }) }), form),
      ),
    ),
    kit.section(
      "4. How it behaves",
      "",
      kit.bullets(
        "The page opens only after the deletion worked. If it fails, you stay in Settings with the usual error.",
        "It has an address of its own, so a refresh shows it again. A person who is logged in goes to Home.",
        "The browser’s Back button does not return to the deleted account.",
        "The name on the tag is only a drawing. The page does not know who you were.",
        "With reduced motion switched on, the empty tag shows at once.",
      ),
    ),
  ];
}

export const styles = sceneStyles;

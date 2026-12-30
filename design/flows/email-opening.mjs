/** The step from "What's your email?" to "Check your email". The pages are in login.mjs. */
import { letter } from "./email-opening/motion.mjs";

const ACCOUNT = "<b>ada@example.com</b>";
const FRAMES = [
  { at: -50, name: "0 s. The link was sent" },
  { at: 200, name: "0.2 s. The flap lifts" },
  { at: 360, name: "0.35 s. It opens" },
  { at: 470, name: "0.45 s. The letter rises" },
  { at: 620, name: "0.6 s. A little too far" },
  { at: 900, name: "0.8 s. It rests" },
];

export const title = "Email login: the letter opens";
export const status = "proposed";

export function render(kit) {
  const send = [
    `<div class="eo-ready">${kit.buttonStack({ align: "center" }, { icon: "MailForward", label: "Send login link", tone: "primary" })}</div>`,
    `<div class="eo-sending">${kit.buttonStack({ align: "center" }, { icon: "MailForward", isLoading: true, label: "Sending login link…", tone: "primary" })}</div>`,
  ].join("");
  const before = [
    kit.heading("What’s your email?", "We’ll send you a login link."),
    kit.field({ isFocused: true, label: "Email", value: "ada@example.com" }),
    `<div class="eo-send">${send}</div>`,
  ].join("");
  const after = [
    kit.heading(
      "Check your email",
      `We sent a login link to ${ACCOUNT}. Tap the button in it to log in.`,
    ),
    kit.buttonStack(
      { align: "center" },
      { isDisabled: true, label: "Resend in 20s" },
      { label: "Use another email", tone: "text" },
    ),
  ].join("");
  const layers = `<div class="eo-layers"><div class="eo-before">${before}</div><div class="eo-after">${after}</div></div>`;
  const live = (screen) => `<div class="eo-live">${screen}</div>`;
  const phone = (screen) =>
    kit
      .phone(
        screen,
        kit.brandPanel({ hasBack: true, visual: letter() }),
        kit.sheet({}, layers),
        kit.keyboard(),
      )
      .replace("wf-phone", "wf-phone eo-phone");

  return [
    kit.section(
      "1. Live",
      "It plays again every few seconds: type, send, open, and back with “Use another email”.",
      live(
        kit.row(
          phone({ note: "The picture grows while the keyboard leaves.", title: "Phone" }),
          phone({ note: "The same motion.", theme: "dark", title: "Dark theme" }),
        ),
      ),
      live(
        kit.desktop({ title: "Desktop" }, kit.split(kit.brandPanel({ visual: letter() }), layers)),
      ),
    ),
    kit.section(
      "2. Frame by frame",
      "The first and the last picture are the ones that the app has today.",
      kit.strip(...FRAMES.map(({ at, name }) => letter({ at }) + name)),
    ),
    kit.section(
      "3. How it behaves",
      "",
      kit.bullets(
        "While the link is being sent, the envelope floats a little.",
        "It opens only after the link was sent. If sending fails, it stays closed and the usual error shows.",
        "The new text is there after half a second. You can tap at any time, so nobody waits for the picture.",
        "Back and “Use another email” play it backwards: the letter slides in and the flap closes.",
        "With reduced motion switched on, the open letter shows at once.",
      ),
    ),
  ];
}

export { styles } from "./email-opening/motion.mjs";

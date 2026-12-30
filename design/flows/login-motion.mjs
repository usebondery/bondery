/** How the pictures on the login pages move. The pages are in login.mjs. */
import { clock, styles as clockStyles } from "./login-motion/clock.mjs";
import { letter, styles as letterStyles } from "./login-motion/letter.mjs";
import { lock, styles as lockStyles } from "./login-motion/lock.mjs";

const ACCOUNT = "<b>ada@example.com</b>";
const LETTER_FRAMES = [
  { at: -50, name: "0 s. The link was sent" },
  { at: 180, name: "0.2 s. The flap lifts" },
  { at: 290, name: "0.3 s. It opens" },
  { at: 380, name: "0.4 s. The letter rises" },
  { at: 620, name: "0.6 s. The lines appear" },
  { at: 900, name: "0.8 s. It rests" },
];
const LOCK_FRAMES = [
  { at: -1200, name: "Waiting. A light passes" },
  { at: 150, name: "0.15 s. The key turns" },
  { at: 300, name: "0.3 s. It is open" },
  { at: 400, name: "0.4 s. It turns green" },
  { at: 560, name: "0.55 s. The check" },
  { at: 900, name: "0.7 s. It rests" },
];

const CLOCK_FRAMES = [
  { at: 0, name: "0 s. The page opens" },
  { at: 170, name: "0.2 s. The hands race" },
  { at: 420, name: "0.4 s" },
  { at: 800, name: "0.8 s. They slow down" },
  { at: 1800, name: "1.8 s. A little too far" },
  { at: 2200, name: "2.1 s. They stop" },
];

export const title = "Login: the letter, the lock and the clock";
export const status = "proposed";

export function render(kit) {
  const send = [
    `<div class="lt-ready">${kit.buttonStack({ align: "center" }, { icon: "MailForward", label: "Send login link", tone: "primary" })}</div>`,
    `<div class="lt-sending">${kit.buttonStack({ align: "center" }, { icon: "MailForward", isLoading: true, label: "Sending login link…", tone: "primary" })}</div>`,
  ].join("");
  const before = [
    kit.heading("What’s your email?", "We’ll send you a login link."),
    kit.field({ isFocused: true, label: "Email", value: "ada@example.com" }),
    `<div class="lt-send">${send}</div>`,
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
  const layers = `<div class="lt-layers"><div class="lt-before">${before}</div><div class="lt-after">${after}</div></div>`;
  const live = (name, ...screens) => `<div class="${name}-live">${screens.join("")}</div>`;
  const phone = (screen) =>
    kit
      .phone(
        screen,
        kit.brandPanel({ hasBack: true, visual: letter() }),
        kit.sheet({}, layers),
        kit.keyboard(),
      )
      .replace("wf-phone", "wf-phone lt-phone");

  const passkey = { icon: "Fingerprint", tone: "passkey" };
  const others = [
    { icon: "Mail", label: "Email me a link" },
    { label: "Cancel", tone: "text" },
  ];
  const busyOthers = others.map((button) => ({ ...button, isDisabled: true }));
  const confirm = [
    kit.heading("Confirm it’s you", "You’re about to delete your account."),
    kit.accountCard({ email: "ada@example.com", initials: "AL", name: "Ada Lovelace" }),
    `<div class="lt-send"><div class="lk-ready">${kit.buttonStack({}, { ...passkey, label: "Continue with passkey" }, ...others)}</div><div class="lk-busy">${kit.buttonStack({}, { ...passkey, isLoading: true, label: "Continuing with passkey…" }, ...busyOthers)}</div></div>`,
  ].join("");
  const confirmPhone = (screen, answer) =>
    kit.phone(
      screen,
      kit.brandPanel({ hasBack: true, visual: lock({ answer }) }),
      kit.sheet({}, confirm),
    );
  const expiredPhone = (screen) =>
    kit.phone(
      screen,
      kit.brandPanel({ visual: clock() }),
      kit.sheet(
        {},
        kit.heading("This sign-in link isn’t valid", "It may have expired or already been used."),
        kit.buttonStack(
          { align: "center" },
          { icon: "MailForward", label: "Request a new link", tone: "primary" },
          { label: "Log in another way", tone: "text" },
        ),
      ),
    );
  const frames = (draw, items) => kit.strip(...items.map(({ at, name }) => draw({ at }) + name));

  return [
    kit.section(
      "1. The letter",
      "It plays again every few seconds: type, send, open, and back with “Use another email”.",
      live(
        "lt",
        kit.row(
          phone({ note: "The picture grows while the keyboard leaves.", title: "Phone" }),
          phone({ note: "The same motion.", theme: "dark", title: "Dark theme" }),
        ),
        kit.desktop({ title: "Desktop" }, kit.split(kit.brandPanel({ visual: letter() }), layers)),
      ),
      kit.label("Frame by frame", "Every layer stays solid, so the purple never shines through."),
      frames(letter, LETTER_FRAMES),
    ),
    kit.section(
      "2. The lock",
      "On “Confirm it’s you”, before a sensitive change.",
      live(
        "lk",
        kit.row(
          confirmPhone({
            note: "The key turns, and the lock becomes a check.",
            title: "Confirmed",
          }),
          confirmPhone(
            { note: "The key does not turn. The usual error shows.", title: "It failed" },
            "no",
          ),
        ),
      ),
      kit.label("Frame by frame", "The check is the same green as on the connect page."),
      frames(lock, LOCK_FRAMES),
    ),
    kit.section(
      "3. The clock",
      "On the page for a login link that is too old. Only the hands move.",
      live(
        "ck",
        kit.row(
          expiredPhone({ note: "The hands race, slow down and stop.", title: "Link expired" }),
          expiredPhone({ note: "The same motion.", theme: "dark", title: "Dark theme" }),
        ),
      ),
      kit.label("Frame by frame", "It ends on the picture that the app has today."),
      frames(clock, CLOCK_FRAMES),
    ),
    kit.section(
      "4. How they behave",
      "",
      kit.bullets(
        "The letter opens only after the link was sent. If sending fails, it stays closed.",
        "You can tap at any time, so nobody waits for the letter.",
        "The light passes over the lock only while we wait for the passkey, GitHub or LinkedIn.",
        "After the check, the page goes back to Settings. That adds 0.7 seconds.",
        "If you confirm with an email link, GitHub or LinkedIn, the lock turns when you come back.",
        "The clock runs once, when the page opens. The buttons work from the start.",
        "With reduced motion switched on, the last picture shows at once.",
      ),
    ),
  ];
}

export const styles = `
.lt-layers, .lt-send { display: grid; }
.lt-layers > *, .lt-send > * { grid-area: 1 / 1; }
.lt-before, .lt-after { display: grid; gap: 12px; align-content: start; }
${letterStyles}
${lockStyles}
${clockStyles}
`;

/** Icons above the title of each email. The texts are the texts that we send today. */
import { readFileSync } from "node:fs";
import { defs, emailIcon, styles as iconStyles } from "./email-icons/icons.mjs";

const LOGOTYPE = readFileSync(
  new URL("../../packages/branding/src/assets/logotype-black.svg", import.meta.url),
).toString("base64");
const WHY = "You’re receiving this because";
const REMINDER_ROWS = `<div class="em-row"><i>AL</i><div><b>Ada Lovelace</b>🎂 Birthday: in 3 days, December 10.</div></div><div class="em-row"><i>GH</i><div><b>Grace Hopper</b>💍 Anniversary: in 7 days, December 14.</div></div>`;
const CONTACT_ROW = `<div class="em-card"><i>AL</i><div><b>Ada Lovelace</b>Mathematician</div></div><small>Phone</small><a>+44 20 7946 0958</a><small>Email</small><a>ada@example.com</a>`;

const EMAILS = [
  {
    button: "Sign in to Bondery",
    icon: "link",
    idea: "The open letter of “Check your email”, so the page and the email match.",
    name: "Sign-in link",
    notes: `${WHY} someone (hopefully you) asked to sign in to Bondery with this email.`,
    text: "This sign-in link expires in 15 minutes.",
    title: "Your sign-in link",
  },
  {
    button: "Open Bondery",
    icon: "welcome",
    idea: "Two people and a heart: what Bondery is for.",
    name: "Welcome",
    notes: `${WHY} you just created a Bondery account.`,
    text: "Bondery helps you stay close to the people who matter — track interactions, remember important dates, and nurture your relationships in one place.",
    title: "Welcome to Bondery",
  },
  {
    body: REMINDER_ROWS,
    button: "Open reminders",
    icon: "reminder",
    idea: "A bell with a heart on it.",
    name: "Reminders",
    text: "For December 7. Open a person to see details or send a note.",
    title: "2 reminders coming up",
  },
  {
    body: CONTACT_ROW,
    icon: "share",
    idea: "A contact card on its way to you.",
    name: "Shared contact",
    notes: "Sent with Bondery. Reply to this email to reach Grace.",
    text: "Grace shared this contact with you",
    title: "Ada Lovelace",
  },
  {
    button: "Manage subscription",
    icon: "trial",
    idea: "The sand runs out.",
    name: "Trial is ending",
    notes: `${WHY} you have a Bondery Premium trial.`,
    text: "After that, your subscription will renew automatically unless you cancel.",
    title: "Your Premium trial ends on January 14",
  },
  {
    icon: "deleted",
    idea: "The train of the goodbye page, seen from behind.",
    name: "Account deleted",
    text: "This confirms that your Bondery account and associated data in our systems have been deleted.",
    title: "Your Bondery account has been deleted",
  },
  {
    button: "Reply to ada@example.com",
    icon: "feedback",
    idea: "Only our team gets this one.",
    name: "Feedback",
    text: "NPS 9 / 10",
    title: "Feedback from ada@example.com",
  },
];
const LOOKS = [
  {
    look: "tile",
    note: "The same tile as on the login pages. It also works on a dark background.",
    title: "A. Purple tile",
  },
  {
    look: "soft",
    note: "Quieter. On a dark background the circle turns into a bright spot.",
    title: "B. Light circle",
  },
  {
    look: "bare",
    note: "Lightest. On a dark background the dark purple parts are hard to see.",
    title: "C. No background",
  },
];

/** The body of the email as `EmailWrapper` and `EmailBody` build it. */
function email({ body = "", button, icon, notes, text, title: heading }, { isLeft, look } = {}) {
  const action = button ? `<div class="em-button">${button}</div>` : "";
  const why = notes ? `<p class="em-notes">${notes}</p>` : "";
  return `<div class="em"${isLeft ? " data-left" : ""}><div class="em-logo"></div>${emailIcon(icon, { look })}<h5>${heading}</h5><p class="em-text">${text}</p>${body}${action}${why}<div class="em-foot">Need help? Visit <u>support</u> or read our <u>documentation</u>.</div></div>`;
}

export const title = "Icons in our emails";
export const status = "proposed";

export function render(kit) {
  const [link, welcome, reminder, share, trial, deleted, feedback] = EMAILS;
  const mail = (item, screen, options) =>
    kit.phone({ isFit: true, note: item.idea, title: item.name, ...screen }, email(item, options));

  const icons = EMAILS.map(({ icon, name }) => `<div>${emailIcon(icon)}<b>${name}</b></div>`).join(
    "",
  );

  return [
    defs,
    kit.section(
      "1. Three looks",
      "The same email each time. The icon is 88 pixels wide, centered above the title.",
      kit.row(
        ...LOOKS.map(({ look, note, title: name }) =>
          mail(reminder, { note, title: name }, { look }),
        ),
      ),
      kit.row(
        ...LOOKS.map(({ look, title: name }) =>
          mail(welcome, { note: "Dark inbox", theme: "dark", title: name }, { look }),
        ),
      ),
    ),
    kit.section(
      "2. One icon for each email",
      "With look A, the one we recommend.",
      `<div class="em-set">${icons}</div>`,
      kit.row(mail(link), mail(welcome), mail(share)),
      kit.row(mail(trial), mail(deleted), mail(feedback)),
    ),
    kit.section(
      "3. The title below the icon",
      "Our titles are on the left today. Below a centered icon, a centered title looks calmer.",
      kit.row(
        mail(link, { note: "Title and first line in the middle.", title: "Centered" }),
        mail(
          link,
          { note: "Only the icon moves to the middle.", title: "On the left, as today" },
          { isLeft: true },
        ),
      ),
    ),
    kit.section(
      "4. How it works",
      "",
      kit.bullets(
        "The icons are PNG files in double size. Gmail and Outlook remove a drawing that is written into the email as SVG.",
        "Our logo is such a drawing today, so Gmail and Outlook do not show it. It becomes a PNG too.",
        "They do not move, because some inboxes show only the first frame of an animation.",
        "An inbox that blocks images shows an empty space there. The email still says everything.",
        "Screen readers skip the icon, because the title says the same.",
      ),
    ),
  ];
}

export const styles = `
.em { display: grid; gap: 0; font-size: 16px; line-height: 24px; padding: 6px 12px; }
.em-logo { inline-size: 130px; block-size: 39px; margin: 6px auto 26px; background: url("data:image/svg+xml;base64,${LOGOTYPE}") center / contain no-repeat; }
.wf-screen[data-theme="dark"] .em-logo { background-image: var(--wf-logotype); }
.em h5 { margin: 20px 0 10px; font-size: 24px; line-height: 32px; font-weight: 700; text-align: center; color: var(--wf-text); text-wrap: balance; }
.wf-screen .em .em-text { margin: 0 0 16px; text-align: center; color: var(--wf-text); }
.em[data-left] h5, .wf-screen .em[data-left] .em-text { text-align: start; }
.em-button { margin: 8px 0; padding: 10px; font-weight: 600; text-align: center; color: #fff; background: var(--wf-panel-from); border-radius: 8px; }
.wf-screen .em .em-notes { margin: 12px 0 0; font-size: 14px; line-height: 20px; }
.em-foot { margin-top: 24px; padding-top: 14px; font-size: 12px; line-height: 18px; color: var(--wf-dimmed); border-top: 1px solid rgb(128 128 128 / 30%); }
.em-row, .em-card { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; font-size: 15px; line-height: 22px; border: 1px solid rgb(128 128 128 / 30%); border-radius: 12px; overflow: hidden; }
.em-row > div { padding: 8px 8px 8px 0; }
.em-row b, .em-card b { display: block; }
.em-row i, .em-card i { display: grid; place-items: center; flex: none; inline-size: 56px; align-self: stretch; font-style: normal; font-size: 13px; font-weight: 700; color: #fff; background: var(--wf-panel-from); }
.em-card { padding: 12px; }
.em-card i { inline-size: 48px; block-size: 48px; border-radius: 50%; align-self: center; }
.em small { font-size: 14px; font-weight: 600; color: var(--wf-dimmed); }
.em a { margin-bottom: 10px; color: var(--wf-panel-from); }
.wf-row + .wf-row { margin-top: 22px; }
.em-set { display: grid; grid-template-columns: repeat(auto-fit, minmax(104px, 1fr)); gap: 18px 8px; font-size: 13px; text-align: center; margin-block: 6px 22px; }
.em-set b { display: block; margin-top: 8px; font-weight: 600; }
${iconStyles}
`;

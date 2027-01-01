/** Icons above the title of each email. The texts are the texts that we send today. */
import { readFileSync } from "node:fs";

/** The files that the emails load. `pnpm --filter @bondery/branding run generate:email-images`. */
const IMAGES_DIR = new URL("../../apps/webapp/public/images/email/", import.meta.url);
/** In the styles, so the page holds each image once. */
function image(name) {
  const data = readFileSync(new URL(`${name}.png`, IMAGES_DIR)).toString("base64");
  return `url("data:image/png;base64,${data}") center / contain no-repeat`;
}
const emailIcon = (name) => `<div class="em-icon" data-icon="${name}"></div>`;

const WHY = "You’re receiving this because";
const REMINDER_ROWS = `<div class="em-row"><i>AL</i><div><b>Ada Lovelace</b>🎂 Birthday: in 3 days, December 10.</div></div><div class="em-row"><i>GH</i><div><b>Grace Hopper</b>💍 Anniversary: in 7 days, December 14.</div></div>`;
const CONTACT_ROW = `<div class="em-card"><i>AL</i><div><b>Ada Lovelace</b>Mathematician</div></div><small>Phone</small><a>+44 20 7946 0958</a><small>Email</small><a>ada@example.com</a>`;

const EMAILS = [
  {
    button: "Sign in to Bondery",
    icon: "sign-in-link",
    idea: "A key with magic sparkles.",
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
    text: "Bondery helps you stay close to the people who matter. Note what you talked about, save their birthdays, and we'll remind you in time.",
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
    icon: "shared-contact",
    idea: "A person who hands you a business card.",
    name: "Shared contact",
    notes: "Sent with Bondery. Reply to this email to reach Grace.",
    text: "Grace shared this contact with you",
    title: "Ada Lovelace",
  },
  {
    button: "Manage subscription",
    icon: "trial-ending",
    idea: "The sand runs out.",
    name: "Trial is ending",
    notes: `${WHY} you have a Bondery Premium trial.`,
    text: "After that, your subscription will renew automatically unless you cancel.",
    title: "Your Premium trial ends on January 14",
  },
  {
    icon: "account-deleted",
    idea: "A name tag without the name, as on the goodbye page.",
    name: "Account deleted",
    text: "This confirms that your Bondery account and associated data in our systems have been deleted.",
    title: "Your Bondery account has been deleted",
  },
  {
    button: "Reply to ada@example.com",
    icon: "feedback",
    idea: "A star with round points. Only our team gets this one.",
    name: "Feedback",
    text: "NPS 9 / 10",
    title: "Feedback from ada@example.com",
  },
];
/** The body of the email as `EmailWrapper` and `EmailBody` build it. */
function email({ body = "", button, icon, notes, text, title: heading }) {
  const action = button ? `<div class="em-button">${button}</div>` : "";
  const why = notes ? `<p class="em-notes">${notes}</p>` : "";
  return `<div class="em"><div class="em-logo"></div>${emailIcon(icon)}<h5>${heading}</h5><p class="em-text">${text}</p>${body}${action}${why}<div class="em-foot">Need help? Visit <u>support</u> or read our <u>documentation</u>.</div></div>`;
}

export const title = "Icons in our emails";
export const status = "built";

export function render(kit) {
  const [link, welcome, reminder, share, trial, deleted, feedback] = EMAILS;
  const mail = (item, screen) =>
    kit.phone({ isFit: true, note: item.idea, title: item.name, ...screen }, email(item));

  const icons = EMAILS.map(({ icon, name }) => `<div>${emailIcon(icon)}<b>${name}</b></div>`).join(
    "",
  );

  return [
    kit.section(
      "1. One icon for each email",
      "Purple tile, 88 pixels wide. Icon and title are in the middle, and the text is on the left.",
      `<div class="em-set">${icons}</div>`,
      kit.row(mail(link), mail(welcome), mail(share)),
      kit.row(mail(reminder), mail(trial), mail(deleted)),
      kit.row(mail(feedback)),
    ),
    kit.section(
      "2. How it works",
      "",
      kit.bullets(
        "The icons and the logo are PNG files in double size. Gmail and Outlook remove an SVG drawing.",
        "They do not move, because some inboxes show only the first frame of an animation.",
        "An inbox that blocks images shows an empty space there. The email still says everything.",
        "Screen readers skip the icon, because the title says the same.",
      ),
    ),
  ];
}

export const styles = `
.em { display: grid; gap: 0; font-size: 16px; line-height: 24px; padding: 6px 12px; }
.em-logo { inline-size: 130px; block-size: 39px; margin: 6px auto 26px; background: ${image("logotype")}; }
.em-icon { display: block; inline-size: 88px; block-size: 88px; margin-inline: auto; }
.em h5 { margin: 20px 0 16px; font-size: 24px; line-height: 32px; font-weight: 700; text-align: center; color: var(--wf-text); text-wrap: balance; }
.wf-screen .em .em-text { margin: 0 0 16px; color: var(--wf-text); }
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
${EMAILS.map(({ icon }) => `.em-icon[data-icon="${icon}"] { background: ${image(icon)}; }`).join("\n")}
`;

/** Log in, connect an app and confirm it's you. Rules: bondery-ux, references/product/login.md. */
const ACCOUNT = "<b>ada@example.com</b>";
const PHONE_ART = 136;
const COMPACT_ART = 88;
const DESKTOP_ART = 160;

export const title = "Log in, connect an app and confirm";
export const status = "proposed";

export function render(kit) {
  const linkedinColor = "var(--wf-linkedin)";
  const methods = [
    {
      icon: "BrandLinkedinFilled",
      iconColor: linkedinColor,
      id: "linkedin",
      label: "Continue with LinkedIn",
    },
    { icon: "BrandGithubFilled", id: "github", label: "Continue with GitHub" },
    { icon: "Fingerprint", id: "passkey", label: "Continue with passkey" },
    { icon: "Mail", id: "email", label: "Continue with email" },
  ];
  // The order never changes. Only the style marks the method that was used last.
  const signInMethods = ({ isBadgeBelow, lastUsed } = {}) => {
    const lastTone = lastUsed === "email" ? "primary" : lastUsed;
    const buttons = methods.map(({ icon, iconColor, id, label }) => ({
      badge: id === lastUsed ? "Last used" : undefined,
      icon,
      iconColor,
      isBadgeBelow,
      label,
      tone: id === lastUsed ? lastTone : undefined,
    }));
    return kit.buttonStack({}, ...buttons);
  };

  const terms = kit.finePrint(
    "By continuing, you agree to our <u>Terms</u> and <u>Privacy Policy</u>.",
  );
  const slogan = "<h3>The open-source personal CRM for building better bonds.</h3>";
  const welcome = (lastUsed) => [
    kit.heading("Welcome", "Log in or create an account."),
    signInMethods({ lastUsed }),
    terms,
  ];
  const checkEmail = (verb) =>
    kit.heading(
      "Check your email",
      `We sent a login link to ${ACCOUNT}. ${verb} the button in it to log in.`,
    );
  const resend = (secondAction) =>
    kit.buttonStack(
      {},
      { isDisabled: true, label: "Resend in 24s" },
      { label: secondAction, tone: "text" },
    );
  const connectHeading = (app) =>
    kit.heading(`Connect ${app}?`, `${app} wants to use the Bondery account ${ACCOUNT}.`);
  const access = [
    kit.option({
      isSelected: true,
      text: "Search and read your contacts and their data.",
      title: "Read only",
    }),
    kit.option({
      text: "Also create, update, and delete contacts and their data.",
      title: "Full access",
    }),
  ];
  const decision = kit.buttonStack(
    { align: "center" },
    { icon: "Check", label: "Approve", tone: "primary" },
    { icon: "X", label: "Deny" },
  );
  const confirm = [
    kit.heading(
      "Confirm it’s you",
      `You’re about to delete your account. Log in once more as ${ACCOUNT}.`,
    ),
    kit.buttonStack(
      {},
      { badge: "Last used", icon: "Fingerprint", label: "Continue with passkey", tone: "passkey" },
      { icon: "Mail", label: "Email me a link" },
      { label: "Cancel", tone: "text" },
    ),
  ];

  /** A step: one drawing on the brand panel, and the text and actions in the sheet. */
  const step = ({ drawing, hasBack, isCompact, ...screen }, ...content) =>
    kit.phone(
      screen,
      kit.brandPanel({
        hasBack,
        isCompact,
        visual: kit.art(drawing, isCompact ? COMPACT_ART : PHONE_ART),
      }),
      kit.sheet({}, ...content),
    );
  const loginScreen = (screen, lastUsed) =>
    kit.phone(
      screen,
      kit.brandPanel({ text: slogan }),
      kit.sheet({ isFill: false }, ...welcome(lastUsed)),
    );
  const desktopStep = (name, drawing, ...content) =>
    kit.desktop(
      { title: name },
      kit.split(kit.brandPanel({ visual: kit.art(drawing, DESKTOP_ART) }), ...content),
    );
  const buttonGroup = (screen, options) =>
    kit.phone({ isFit: true, ...screen }, signInMethods(options));

  return [
    kit.section(
      "1. The buttons",
      "The order never changes. Icons share one line, labels share one line.",
      kit.row(
        buttonGroup({
          note: "No button stands out, because we know nothing yet.",
          title: "First visit, or cookies cleared",
        }),
        buttonGroup(
          { note: "Same place, now in its own color.", title: "LinkedIn was used last" },
          { lastUsed: "linkedin" },
        ),
        buttonGroup({ title: "GitHub was used last" }, { lastUsed: "github" }),
        buttonGroup({ title: "Email was used last" }, { lastUsed: "email" }),
        buttonGroup(
          { note: "The badge goes below the label.", title: "Very small phone", width: 320 },
          { isBadgeBelow: true, lastUsed: "linkedin" },
        ),
        buttonGroup(
          { note: "Black turns white, so it stands out.", theme: "dark", title: "Dark theme" },
          { lastUsed: "github" },
        ),
      ),
    ),
    kit.section(
      "2. Log in",
      "Title, text and buttons start at the same edge.",
      kit.row(
        loginScreen({ note: "All buttons equal.", title: "First visit" }),
        loginScreen(
          { note: "Only the look of one button changes.", title: "Coming back" },
          "linkedin",
        ),
        loginScreen(
          { note: "Same purple, dark sheet.", theme: "dark", title: "Dark theme" },
          "email",
        ),
      ),
    ),
    kit.section(
      "3. Log in with email",
      "Each step has one drawing, centered in the purple.",
      kit.row(
        kit.phone(
          { note: "The button stays above the keyboard.", title: "Type your email" },
          kit.brandPanel({ hasBack: true, isCompact: true, visual: kit.art("mail", COMPACT_ART) }),
          kit.sheet(
            {},
            kit.heading("What’s your email?", "We’ll send you a login link."),
            kit.field({ isFocused: true, label: "Email", value: "ada@example.com" }),
            kit.buttonStack(
              { align: "center" },
              { icon: "MailForward", label: "Send login link", tone: "primary" },
            ),
          ),
          kit.keyboard(),
        ),
        step(
          {
            drawing: "mailOpen",
            hasBack: true,
            note: "Its own step, not a message that disappears.",
            title: "Check your email",
          },
          checkEmail("Tap"),
          resend("Use another email"),
        ),
        step(
          {
            drawing: "mailExpired",
            note: "Opened too late, or for the second time.",
            title: "Link no longer works",
          },
          kit.heading("This sign-in link isn’t valid", "It may have expired or already been used."),
          kit.buttonStack(
            { align: "center" },
            { icon: "MailForward", label: "Request a new link", tone: "primary" },
            { label: "Log in another way", tone: "text" },
          ),
        ),
      ),
    ),
    kit.section(
      "4. Connect an app",
      "AI assistants and the browser extension. It starts in the app, and returns there after Approve.",
      kit.row(
        step(
          {
            drawing: "connect",
            note: "Only if you are logged out. The title says why you are here.",
            title: "Step 1: log in",
          },
          kit.heading("Log in to connect Claude", "Then you choose what it can do."),
          signInMethods(),
          terms,
        ),
        step(
          {
            drawing: "mailOpen",
            hasBack: true,
            note: "This link must open on the same device.",
            title: "Step 1, with email",
          },
          checkEmail("Tap"),
          kit.notice({
            icon: "DeviceMobile",
            text: "Open the link on this device, or Claude can’t connect.",
          }),
          resend("Use another email"),
        ),
        step(
          {
            drawing: "connect",
            note: "Both choices in view. Read only is preselected.",
            title: "Step 2: choose access",
          },
          connectHeading("Claude"),
          ...access,
          decision,
        ),
        step(
          {
            drawing: "connect",
            isCompact: true,
            note: "The warning for apps on localhost.",
            title: "App on your computer",
          },
          connectHeading("Cursor"),
          kit.notice({
            text: "This app is running on this computer. Continue only if you started it.",
          }),
          ...access,
          decision,
        ),
        step(
          {
            drawing: "browser",
            note: "No access choice. It lists what it needs.",
            title: "Browser extension",
          },
          kit.heading(
            "Connect the Chrome extension?",
            `It will use the Bondery account ${ACCOUNT}.`,
          ),
          kit.checklist(
            "Use the Bondery API on your behalf",
            "View your profile information",
            "Stay signed in until you revoke access",
          ),
          decision,
        ),
        step(
          {
            drawing: "connectFailed",
            note: "One sentence on what to do next.",
            title: "It failed",
          },
          kit.heading(
            "Couldn’t connect",
            "This request is no longer valid. Go back to the app and connect again.",
          ),
        ),
        step(
          { drawing: "connect", theme: "dark", title: "Dark theme" },
          connectHeading("Claude"),
          ...access,
          decision,
        ),
      ),
    ),
    kit.section(
      "5. Confirm it’s you",
      "Before a sensitive change, such as a new API key or deleting the account.",
      kit.row(
        step(
          {
            drawing: "shield",
            hasBack: true,
            note: "Says what you are about to do, and with which account.",
            title: "Choose a method",
          },
          ...confirm,
        ),
        step(
          {
            drawing: "mailOpen",
            hasBack: true,
            note: "“Email me a link” sends it at once.",
            title: "Email sent",
          },
          kit.heading(
            "Check your email",
            `We sent a link to ${ACCOUNT}. Tap the button in it to continue.`,
          ),
          resend("Cancel"),
        ),
        step(
          {
            drawing: "shield",
            hasBack: true,
            note: "The panel is there from the start, so nothing jumps.",
            title: "Loading",
          },
          kit.spinner(),
        ),
      ),
    ),
    kit.section(
      "6. Desktop",
      "The split card stays. The purple half holds the same drawing.",
      kit.desktop(
        { title: "Log in" },
        kit.split(
          kit.brandPanel({
            text: `<div>${slogan}<div class="login-benefits">${kit.checklist(
              "Free forever",
              "Import data from socials",
              "Plug in your own apps",
            )}</div></div><span></span>`,
          }),
          ...welcome("linkedin"),
        ),
      ),
      desktopStep("Check your email", "mailOpen", checkEmail("Click"), resend("Use another email")),
      desktopStep("Connect an app", "connect", connectHeading("Claude"), ...access, decision),
      desktopStep("Confirm it’s you", "shield", ...confirm),
    ),
  ];
}

export const styles = `
.login-benefits {
  --wf-check: #fff;
  margin-block-start: 22px;
}
`;

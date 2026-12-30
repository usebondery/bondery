/** Log in, connect an app and confirm it's you. Rules: bondery-ux, references/product/login.md. */
const ACCOUNT = "<b>ada@example.com</b>";
const PHONE_ART = 124;
const COMPACT_ART = 76;
const DESKTOP_ART = 168;
const DRAWINGS = [
  { drawing: "mail", name: "Type your email" },
  { drawing: "mail-open", name: "Check your email" },
  { drawing: "mail-expired", name: "Link expired" },
  { drawing: "shield", name: "Confirm it’s you" },
];
const CONNECT_STATES = [
  { app: "anthropic", name: "Asks", state: "idle" },
  { app: "anthropic", name: "Connected", state: "connected" },
  { app: "anthropic", name: "Not connected", state: "failed" },
  { app: "cursor", name: "Cursor", state: "idle" },
  { iconName: "PuzzleFilled", name: "Browser extension", state: "idle" },
  { name: "Unknown app", state: "idle" },
];
/** The five sizes of the loader in Mantine, from xs to xl. */
const LOADER_SIZES = [18, 22, 36, 44, 58];

export const title = "Log in, connect an app and confirm";
export const status = "built";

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
  // The order never changes. All methods have their color until we know which one was used last.
  const signInMethods = ({ busy, isBadgeBelow, lastUsed, unavailable } = {}) => {
    const buttons = methods.map(({ icon, iconColor, id, label }) => {
      const isBusy = id === busy;
      const hasColor = lastUsed === undefined || id === lastUsed;
      const color = id === "email" ? "primary" : id;
      return {
        badge: id === lastUsed ? "Last used" : undefined,
        icon,
        iconColor,
        isBadgeBelow,
        isDisabled: id === unavailable || (busy !== undefined && !isBusy),
        isLoading: isBusy,
        label: isBusy ? label.replace("Continue", "Continuing").concat("…") : label,
        tone: hasColor ? color : undefined,
      };
    });
    return kit.buttonStack({}, ...buttons);
  };

  const terms = kit.finePrint(
    "By continuing, you agree to our <u>Terms</u> and <u>Privacy Policy</u>.",
  );
  const slogan = "<h3>The open-source personal CRM for building better bonds.</h3>";
  const benefits = kit.checklist(
    "Free forever",
    "Import data from socials",
    "Plug in your own apps",
  );
  const marketing = `<div>${slogan}<div class="login-benefits">${benefits}</div></div><span></span>`;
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
      { isDisabled: true, label: "Resend in 14s" },
      { label: secondAction, tone: "text" },
    );
  const connectHeading = (app) =>
    kit.heading(`Connect ${app}?`, `${app} wants to use the Bondery account ${ACCOUNT}.`);
  const readOnly = kit.option({
    isSelected: true,
    text: "Search and read your contacts and their data.",
    title: "Read only",
  });
  const fullAccess = {
    text: "Also create, update, and delete contacts and their data.",
    title: "Full access",
  };
  const access = [readOnly, kit.option(fullAccess)];
  const decision = kit.buttonStack(
    { align: "center", isFooter: true },
    { icon: "Check", label: "Approve", tone: "primary" },
    { icon: "X", label: "Deny" },
  );
  const account = kit.accountCard({
    email: "ada@example.com",
    initials: "AL",
    name: "Ada Lovelace",
  });
  const confirm = [
    kit.heading("Confirm it’s you", "You’re about to delete your account."),
    account,
    kit.buttonStack(
      {},
      { badge: "Last used", icon: "Fingerprint", label: "Continue with passkey", tone: "passkey" },
      { icon: "Mail", label: "Email me a link" },
      { label: "Cancel", tone: "text" },
    ),
  ];

  const visual = ({ connect, drawing }, size) =>
    connect ? kit.connectArt({ ...connect, size }) : kit.glassArt(drawing, size);
  /** A step: one drawing on the brand panel, and the text and actions in the sheet. */
  const step = ({ connect, drawing, hasBack, isCompact, ...screen }, ...content) =>
    kit.phone(
      screen,
      kit.brandPanel({
        hasBack,
        isCompact,
        visual: visual({ connect, drawing }, isCompact ? COMPACT_ART : PHONE_ART),
      }),
      kit.sheet({}, ...content),
    );
  const loginScreen = (screen, lastUsed) =>
    kit.phone(
      screen,
      kit.brandPanel({ text: slogan }),
      kit.sheet({ isFill: false }, ...welcome(lastUsed)),
    );
  const desktopStep = ({ connect, drawing, title: name }, ...content) =>
    kit.desktop(
      { title: name },
      kit.split(kit.brandPanel({ visual: visual({ connect, drawing }, DESKTOP_ART) }), ...content),
    );
  const buttonGroup = (screen, options) =>
    kit.phone({ isFit: true, ...screen }, signInMethods(options));

  const pictures = (size) =>
    kit.strip(...DRAWINGS.map(({ drawing, name }) => kit.glassArt(drawing, size) + name));
  const oldLoader = (size) => `<span class="login-old-loader" style="--size:${size}px"></span>`;
  const loaders = (name, draw) =>
    `<div class="login-loaders"><b>${name}</b>${LOADER_SIZES.map(draw).join("")}</div>`;
  const loaderScreen = (screen) =>
    kit.phone(
      { isFit: true, ...screen },
      loaders("Today", oldLoader),
      loaders("New", kit.spinner),
      kit.buttonStack(
        {},
        { icon: "Mail", isLoading: true, label: "Sending login link…", tone: "primary" },
        { icon: "Mail", isLoading: true, label: "Loading more people…" },
      ),
    );

  return [
    kit.section(
      "1. The pictures",
      "Four drawings in two tints, on one glass tile. Every corner is round, like the logo.",
      pictures(92),
      kit.label("Small", "Next to the keyboard, where space is tight."),
      pictures(56),
      kit.label("Connect an app", "The app and Bondery, with a line that closes after Approve."),
      kit.strip(
        ...CONNECT_STATES.map(
          ({ name, ...connect }) => kit.connectArt({ ...connect, size: 76 }) + name,
        ),
      ),
    ),
    kit.section(
      "2. The loader",
      "Changes in the whole app. The arc gets round ends and runs in a full ring.",
      kit.row(loaderScreen({ title: "Light" }), loaderScreen({ theme: "dark", title: "Dark" })),
    ),
    kit.section(
      "3. The buttons",
      "The order never changes. Icons share one line, labels share one line.",
      kit.row(
        buttonGroup({
          note: "All in color, because we don’t know the last one.",
          title: "First visit, or cookies cleared",
        }),
        buttonGroup(
          { note: "It keeps its color. The others step back.", title: "LinkedIn was used last" },
          { lastUsed: "linkedin" },
        ),
        buttonGroup({ title: "GitHub was used last" }, { lastUsed: "github" }),
        buttonGroup({ title: "Passkey was used last" }, { lastUsed: "passkey" }),
        buttonGroup({ title: "Email was used last" }, { lastUsed: "email" }),
        buttonGroup(
          { note: "The loader takes the place of the icon.", title: "After a tap" },
          { busy: "github" },
        ),
        buttonGroup(
          { note: "Self-hosted, without GitHub login.", title: "Method not set up" },
          { unavailable: "github" },
        ),
        buttonGroup(
          { note: "The badge goes below the label.", title: "Very small phone", width: 320 },
          { isBadgeBelow: true, lastUsed: "linkedin" },
        ),
        buttonGroup({
          note: "GitHub black turns white, so it shows.",
          theme: "dark",
          title: "Dark, first visit",
        }),
        buttonGroup({ theme: "dark", title: "Dark, GitHub last" }, { lastUsed: "github" }),
      ),
    ),
    kit.section(
      "4. Log in",
      "Title, text and buttons start at the same edge.",
      kit.row(
        loginScreen({ note: "All methods in color.", title: "First visit" }),
        loginScreen(
          { note: "Only the last used one keeps its color.", title: "Coming back" },
          "linkedin",
        ),
        loginScreen(
          { note: "Same purple, dark sheet.", theme: "dark", title: "Dark theme" },
          "email",
        ),
        kit.phone(
          { note: "Says what to do instead. Cancelling shows nothing.", title: "Passkey failed" },
          kit.brandPanel({ text: slogan }),
          kit.sheet({ isFill: false }, ...welcome("passkey")),
          kit.toast("Authentication error", "Passkey timed out. Try again."),
        ),
      ),
    ),
    kit.section(
      "5. Log in with email",
      "Each step has one drawing, centered in the purple.",
      kit.row(
        kit.phone(
          { note: "The button stays above the keyboard.", title: "Type your email" },
          kit.brandPanel({
            hasBack: true,
            isCompact: true,
            visual: kit.glassArt("mail", COMPACT_ART),
          }),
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
            drawing: "mail-open",
            hasBack: true,
            note: "Its own step, not a message that disappears.",
            title: "Check your email",
          },
          checkEmail("Tap"),
          resend("Use another email"),
        ),
        step(
          {
            drawing: "mail-open",
            hasBack: true,
            note: "After 20 seconds.",
            title: "Send it again",
          },
          checkEmail("Tap"),
          kit.buttonStack(
            { align: "center" },
            { icon: "MailForward", label: "Resend sign-in link" },
            { label: "Use another email", tone: "text" },
          ),
        ),
        step(
          {
            drawing: "mail-expired",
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
      "6. Connect an app",
      "AI assistants and the browser extension. It starts in the app, and returns there after Approve.",
      kit.row(
        step(
          {
            connect: { app: "anthropic" },
            note: "Only if you are logged out. The title says why you are here.",
            title: "Step 1: log in",
          },
          kit.heading("Log in to connect Claude", "Then you choose what it can do."),
          signInMethods(),
          terms,
        ),
        step(
          {
            drawing: "mail-open",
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
            connect: { app: "anthropic" },
            note: "Both choices in view. Read only is preselected.",
            title: "Step 2: choose access",
          },
          connectHeading("Claude"),
          ...access,
          decision,
        ),
        step(
          {
            connect: { app: "anthropic" },
            note: "The app did not ask for more, so Full access is off.",
            title: "App that only reads",
          },
          connectHeading("Claude"),
          readOnly,
          kit.option({ ...fullAccess, isDisabled: true }),
          decision,
        ),
        step(
          {
            connect: { app: "cursor" },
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
            connect: { app: "anthropic", state: "connected" },
            note: "For a moment. Then the browser goes back to Claude.",
            title: "Approved",
          },
          kit.heading("Claude is connected", "Taking you back to Claude…"),
        ),
        step(
          {
            connect: { app: "cursor", state: "connected" },
            note: "The app opens beside the browser, so this page stays.",
            title: "Approved, app on your computer",
          },
          kit.heading("Cursor is connected", "You can go back to Cursor now."),
        ),
        step(
          {
            connect: { iconName: "PuzzleFilled" },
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
            connect: { state: "failed" },
            note: "One sentence on what to do next.",
            title: "It failed",
          },
          kit.heading(
            "Couldn’t connect",
            "This request is no longer valid. Go back to the app and connect again.",
          ),
        ),
        step(
          { connect: { app: "openai" }, theme: "dark", title: "Dark theme" },
          connectHeading("ChatGPT"),
          ...access,
          decision,
        ),
        step(
          {
            connect: {},
            note: "The star stands for an app that we do not know.",
            title: "Unknown app",
          },
          connectHeading("Example app"),
          ...access,
          decision,
        ),
      ),
    ),
    kit.section(
      "7. Confirm it’s you",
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
            drawing: "mail-open",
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
            note: "No cookie, so both are in color. Only linked methods show.",
            title: "Last method unknown",
          },
          kit.heading("Confirm it’s you", "You’re about to create an API key."),
          account,
          kit.buttonStack(
            {},
            { icon: "BrandGithubFilled", label: "Continue with GitHub", tone: "github" },
            { icon: "Mail", label: "Email me a link", tone: "primary" },
            { label: "Cancel", tone: "text" },
          ),
        ),
        kit.phone(
          { note: "The new loader. The panel is there from the start.", title: "Loading" },
          kit.brandPanel({ hasBack: true, visual: kit.glassArt("shield", PHONE_ART) }),
          kit.sheet({ isCentered: true }, kit.spinner()),
        ),
      ),
    ),
    kit.section(
      "8. Desktop",
      "The split card stays. The purple half holds the same drawing.",
      kit.desktop(
        { title: "First visit" },
        kit.split(kit.brandPanel({ text: marketing }), ...welcome()),
      ),
      kit.desktop(
        { title: "Coming back" },
        kit.split(kit.brandPanel({ text: marketing }), ...welcome("linkedin")),
      ),
      desktopStep(
        { drawing: "mail-open", title: "Check your email" },
        checkEmail("Click"),
        resend("Use another email"),
      ),
      desktopStep(
        { connect: { app: "anthropic" }, title: "Connect an app" },
        connectHeading("Claude"),
        ...access,
        decision,
      ),
      desktopStep({ drawing: "shield", title: "Confirm it’s you" }, ...confirm),
    ),
  ];
}

export const styles = `
.login-benefits {
  --wf-check: #fff;
  margin-block-start: 22px;
}

.login-loaders {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  min-block-size: 58px;
  margin-block-end: 18px;
}

.login-loaders b {
  inline-size: 54px;
}

.login-loaders .wf-spinner {
  margin: 0;
}

.login-old-loader {
  flex: none;
  inline-size: var(--size);
  block-size: var(--size);
  border: calc(var(--size) / 8) solid var(--wf-primary);
  border-inline-start-color: transparent;
  border-radius: 50%;
  animation: wf-turn 1.2s linear infinite;
}

`;

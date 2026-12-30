/** Which picture belongs in the purple panel of a sign-in page: a glass tile or a drawing. */
const ACCOUNT = "<b>ada@example.com</b>";
const PICTURES = [
  { drawing: "mail", icon: "MailFilled", name: "Type your email" },
  { drawing: "mailOpen", icon: "MailOpenedFilled", name: "Check your email" },
  { drawing: "mailExpired", icon: "ClockFilled", name: "Link expired" },
  { drawing: "shield", icon: "ShieldLockFilled", name: "Confirm" },
  { drawing: "connect", icon: "KeyFilled", name: "Connect an app" },
  { drawing: "browser", icon: "PuzzleFilled", name: "Browser extension" },
];

export const title = "Sign-in picture: glass tile or drawing";
export const status = "proposed";

export function render(kit) {
  const glass = (size, picture) =>
    `<span class="glass" style="inline-size:${size}px;block-size:${size}px">${picture}</span>`;
  const options = [
    {
      draw: ({ icon }, size) => glass(size, kit.icon(icon, { size: Math.round(size * 0.58) })),
      name: "Glass tile",
      note: "One look for all screens. A new screen needs a standard icon.",
    },
    {
      draw: ({ drawing }, size) => kit.art(drawing, Math.round(size * 1.14)),
      name: "Two-tint drawings",
      note: "Bigger and warmer. Each new screen needs a new drawing.",
    },
    {
      draw: ({ drawing }, size) =>
        glass(Math.round(size * 1.12), kit.art(drawing, Math.round(size * 0.74))),
      name: "Drawing on glass",
      note: "The drawings, held together by the tile.",
    },
  ];
  const [, checkEmail, , confirm, connect] = PICTURES;
  const resend = kit.buttonStack(
    {},
    { isDisabled: true, label: "Resend in 24s" },
    { label: "Use another email", tone: "text" },
  );
  const screens = [
    {
      body: [kit.heading("Check your email", `We sent a login link to ${ACCOUNT}.`), resend],
      picture: checkEmail,
    },
    {
      body: [
        kit.heading("Confirm it’s you", "You’re about to delete your account."),
        kit.buttonStack(
          {},
          { icon: "Fingerprint", label: "Continue with passkey" },
          { icon: "Mail", label: "Email me a link" },
        ),
      ],
      picture: confirm,
    },
    {
      body: [
        kit.heading("Connect Claude?", `Claude wants to use the account ${ACCOUNT}.`),
        kit.buttonStack(
          { align: "center" },
          { icon: "Check", label: "Approve", tone: "primary" },
          { icon: "X", label: "Deny" },
        ),
      ],
      picture: connect,
    },
  ];
  const phones = ({ draw, name, note }) => [
    kit.label(name, note),
    kit.row(
      ...screens.map(({ body, picture }) =>
        kit.phone(
          { height: 560 },
          kit.brandPanel({ visual: `<div class="picture">${draw(picture, 124)}</div>` }),
          kit.sheet({}, ...body),
        ),
      ),
    ),
  ];
  const strips = (size) =>
    options.map(
      ({ draw, name }) =>
        kit.label(name) +
        kit.strip(...PICTURES.map((picture) => draw(picture, size) + picture.name)),
    );

  return [
    kit.section(
      "1. The same three screens",
      "Compare down the page. Only the picture changes.",
      ...options.flatMap(phones),
    ),
    kit.section("2. The full set", "", ...strips(80)),
    kit.section("3. Small", "The size next to the keyboard, where space is tight.", ...strips(50)),
    kit.section(
      "4. Desktop",
      "The purple half is large, so the picture has to hold it alone.",
      ...options.map(({ draw, name }) =>
        kit.desktop(
          { title: name },
          kit.split(kit.brandPanel({ visual: draw(checkEmail, 155) }), ...screens[0].body),
        ),
      ),
    ),
  ];
}

export const styles = `
.glass {
  display: grid;
  place-items: center;
  color: #fff;
  background: rgb(255 255 255 / 17%);
  border: 1px solid rgb(255 255 255 / 28%);
  border-radius: 29%;
}

.picture {
  display: grid;
  place-items: center;
  block-size: 142px;
}
`;

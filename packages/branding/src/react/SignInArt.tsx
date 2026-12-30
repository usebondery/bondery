import type { CSSProperties, ReactElement } from "react";

type SignInArtName =
  "browser" | "connect" | "connect-failed" | "mail" | "mail-expired" | "mail-open" | "shield";

/** Apps whose logo can sit in the `connect` drawing. */
type SignInArtApp =
  | "chatgpt"
  | "claude"
  | "cursor"
  | "gemini"
  | "grok"
  | "hermes"
  | "mistral"
  | "perplexity"
  | "vscode";

/** One entry per file, so a bundler can resolve each drawing at build time. */
const SIGN_IN_ART_SRC: Record<SignInArtName, string> = {
  browser: new URL("../assets/sign-in/browser.svg", import.meta.url).href,
  connect: new URL("../assets/sign-in/connect.svg", import.meta.url).href,
  "connect-failed": new URL("../assets/sign-in/connect-failed.svg", import.meta.url).href,
  mail: new URL("../assets/sign-in/mail.svg", import.meta.url).href,
  "mail-expired": new URL("../assets/sign-in/mail-expired.svg", import.meta.url).href,
  "mail-open": new URL("../assets/sign-in/mail-open.svg", import.meta.url).href,
  shield: new URL("../assets/sign-in/shield.svg", import.meta.url).href,
};

const CONNECT_APP_SRC = new URL("../assets/sign-in/connect-app.svg", import.meta.url).href;

const APP_LOGO_SRC: Record<SignInArtApp, string> = {
  chatgpt: new URL("../assets/brands/openai.svg", import.meta.url).href,
  claude: new URL("../assets/brands/anthropic.svg", import.meta.url).href,
  cursor: new URL("../assets/brands/cursor.svg", import.meta.url).href,
  gemini: new URL("../assets/brands/google-gemini.svg", import.meta.url).href,
  grok: new URL("../assets/brands/grok.svg", import.meta.url).href,
  hermes: new URL("../assets/brands/hermes.svg", import.meta.url).href,
  mistral: new URL("../assets/brands/mistral.svg", import.meta.url).href,
  perplexity: new URL("../assets/brands/perplexity.svg", import.meta.url).href,
  vscode: new URL("../assets/brands/visual-studio-code.svg", import.meta.url).href,
};

/** The center of the empty tile in `connect-app.svg` is at 27 of 96. The logo is 28 wide. */
const APP_LOGO_STYLE: CSSProperties = {
  height: "29.17%",
  left: "13.54%",
  objectFit: "contain",
  position: "absolute",
  top: "13.54%",
  width: "29.17%",
};

/** The glass tile under a drawing. It is made for a primary-color background. */
const TILE_STYLE: CSSProperties = {
  background: "linear-gradient(145deg, rgb(255 255 255 / 32%), rgb(255 255 255 / 10%))",
  borderRadius: "30%",
  boxShadow:
    "inset 0 0 0 1px rgb(255 255 255 / 22%), inset 0 1.5px 0 rgb(255 255 255 / 35%), 0 14px 30px rgb(74 16 105 / 28%)",
  display: "grid",
  flexShrink: 0,
  placeItems: "center",
};

type SignInArtProps = {
  /** Shows the logo of this app in the `connect` drawing. Other drawings ignore it. */
  app?: SignInArtApp;
  name: SignInArtName;
  /** Edge of the square tile. The drawing fills 66% of it. */
  size: number | string;
};

/** Decorative drawing for a sign-in screen, on a glass tile. */
function SignInArt({ app, name, size }: SignInArtProps): ReactElement {
  const logoSrc = name === "connect" && app ? APP_LOGO_SRC[app] : undefined;

  return (
    <span style={{ ...TILE_STYLE, height: size, width: size }}>
      <span
        style={{
          filter: "drop-shadow(0 5px 8px rgb(74 16 105 / 26%))",
          height: "66%",
          position: "relative",
          width: "66%",
        }}
      >
        <img
          alt=""
          src={logoSrc ? CONNECT_APP_SRC : SIGN_IN_ART_SRC[name]}
          style={{ display: "block", height: "100%", width: "100%" }}
        />
        {logoSrc ? <img alt="" src={logoSrc} style={APP_LOGO_STYLE} /> : null}
      </span>
    </span>
  );
}

export { SignInArt, type SignInArtApp, type SignInArtName, type SignInArtProps };

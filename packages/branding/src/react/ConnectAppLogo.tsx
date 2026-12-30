import type { CSSProperties, ReactElement } from "react";

/** Apps whose logo we can show on the pages that connect an app. */
type ConnectAppName =
  | "chatgpt"
  | "claude"
  | "cursor"
  | "gemini"
  | "grok"
  | "hermes"
  | "mistral"
  | "perplexity"
  | "vscode";

/** One entry per file, so a bundler can resolve each logo at build time. */
const APP_LOGO_SRC: Record<ConnectAppName, string> = {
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

type ConnectAppLogoProps = {
  app: ConnectAppName;
  className?: string;
  style?: CSSProperties;
};

/** Decorative logo of an app, unchanged. It needs a white background. */
function ConnectAppLogo({ app, className, style }: ConnectAppLogoProps): ReactElement {
  return <img alt="" className={className} src={APP_LOGO_SRC[app]} style={style} />;
}

export { ConnectAppLogo, type ConnectAppLogoProps, type ConnectAppName };

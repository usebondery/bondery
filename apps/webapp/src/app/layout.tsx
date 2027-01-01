import "./globals.css";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/tiptap/styles.css";
import "@mantine/dropzone/styles.css";
import "@mantine/spotlight/styles.css";
import "@mantine/nprogress/styles.css";
import "@mantine/code-highlight/styles.css";
import "flag-icons/css/flag-icons.min.css";
import "@bondery/mantine-next/styles";
import { dirForLocale } from "@bondery/schemas/locale";
import { ColorSchemeScript, mantineHtmlProps } from "@mantine/core";
import type { Viewport } from "next";
import { Lexend } from "next/font/google";
import { headers } from "next/headers";
import { WebappMantineProvider } from "@/components/shell/WebappMantineProvider";
import { WebappRuntimeConfigShell } from "@/components/shell/WebappRuntimeConfigShell";
import { localeBodyFontStyle } from "@/lib/i18n/localeFont";
import { resolveLocaleSettings } from "@/lib/i18n/resolveLocaleSettings";
import { rootMetadata } from "@/lib/metadata/rootMetadata";
import { resolveWebappRuntimeConfig } from "@/lib/platform/deploymentFeatures.server";
import { INSTALL_PROMPT_SCRIPT } from "@/lib/pwa/installPrompt";
import { computeColorScheme } from "@/lib/theme/computeColorScheme";
import { resolveSsrColorScheme } from "@/lib/theme/resolveSsrColorScheme";

const lexend = Lexend({
  subsets: ["latin", "latin-ext"],
  variable: "--font-lexend",
});

const BONDERY_RUNTIME_CONFIG_SCRIPT_ID = "bondery-runtime-config";
const INSTALL_PROMPT_SCRIPT_ID = "bondery-install-prompt";

export const metadata = rootMetadata;

export const viewport: Viewport = {
  // The keyboard shrinks the layout, so a bottom sheet and its actions stay above it.
  interactiveWidget: "resizes-content",
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headersList = await headers();
  const nonce = headersList.get("x-nonce") ?? undefined;
  const [{ locale }, colorScheme, runtimeConfig] = await Promise.all([
    resolveLocaleSettings(),
    resolveSsrColorScheme(),
    resolveWebappRuntimeConfig(),
  ]);
  const documentDirection = dirForLocale(locale);
  const localeFontStyle = localeBodyFontStyle(locale);
  const prefersDark = headersList.get("sec-ch-prefers-color-scheme") === "dark";
  const computedColorScheme = computeColorScheme(colorScheme, prefersDark);
  const runtimeConfigJson = JSON.stringify(runtimeConfig).replaceAll("<", "\\u003c");

  return (
    <html
      lang={locale}
      {...mantineHtmlProps}
      className={lexend.variable}
      data-mantine-color-scheme={computedColorScheme}
      dir={documentDirection}
    >
      <head>
        <ColorSchemeScript
          defaultColorScheme={colorScheme}
          forceColorScheme={colorScheme !== "auto" ? computedColorScheme : undefined}
          nonce={nonce}
        />
        <script id={BONDERY_RUNTIME_CONFIG_SCRIPT_ID} nonce={nonce}>
          {`window.__BONDERY_RUNTIME_CONFIG__=${runtimeConfigJson};`}
        </script>
        <script id={INSTALL_PROMPT_SCRIPT_ID} nonce={nonce}>
          {INSTALL_PROMPT_SCRIPT}
        </script>
      </head>
      <body style={localeFontStyle}>
        <WebappRuntimeConfigShell config={runtimeConfig}>
          <WebappMantineProvider defaultColorScheme={colorScheme} direction={documentDirection}>
            {children}
          </WebappMantineProvider>
        </WebappRuntimeConfigShell>
      </body>
    </html>
  );
}

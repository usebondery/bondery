import "../marketing.css";
import { DEFAULT_LOCALE, type SupportedLocale } from "@bondery/schemas/locale";
import { Box, Flex } from "@mantine/core";
import { getResources, getT } from "next-i18next/server";
import { Footer, Header } from "@/components/landing";
import { MantineShell } from "@/components/mantine-shell";
import { preloadWebsiteNamespaces } from "@/lib/i18n/preloadNamespaces.server";
import { WebsiteI18nProvider } from "@/lib/i18n/WebsiteI18nProvider";

/**
 * Site chrome for English-only marketing routes (docs, blog, legal).
 */
export default async function EnglishMarketingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await preloadWebsiteNamespaces(DEFAULT_LOCALE, ["website.shell"]);
  const { i18n } = await getT("common", { lng: DEFAULT_LOCALE });
  const resources = getResources(i18n);

  return (
    <WebsiteI18nProvider locale={DEFAULT_LOCALE as SupportedLocale} resources={resources}>
      <MantineShell>
        <Flex direction="column" mih="100dvh">
          <Header />
          <Box component="main" flex="1 1 auto">
            {children}
          </Box>
          <Footer />
        </Flex>
      </MantineShell>
    </WebsiteI18nProvider>
  );
}

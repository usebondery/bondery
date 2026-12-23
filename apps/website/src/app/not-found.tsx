import "./marketing.css";
import { DEFAULT_LOCALE, type SupportedLocale } from "@bondery/schemas/locale";
import { getResources, getT } from "next-i18next/server";
import { Footer, Header } from "@/components/landing";
import { MantineShell } from "@/components/mantine-shell";
import { NotFoundView, notFoundMetadata } from "@/components/not-found-view";
import { preloadWebsiteNamespaces } from "@/lib/i18n/preloadNamespaces.server";
import { WebsiteI18nProvider } from "@/lib/i18n/WebsiteI18nProvider";

export const metadata = notFoundMetadata;

export default async function Page() {
  await preloadWebsiteNamespaces(DEFAULT_LOCALE, ["website.shell"]);
  const { i18n } = await getT("common", { lng: DEFAULT_LOCALE });
  const resources = getResources(i18n);

  return (
    <WebsiteI18nProvider locale={DEFAULT_LOCALE as SupportedLocale} resources={resources}>
      <MantineShell>
        <Header />
        <main>
          <NotFoundView />
        </main>
        <Footer />
      </MantineShell>
    </WebsiteI18nProvider>
  );
}

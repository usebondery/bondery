import {
  coerceSupportedLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@bondery/schemas/locale";
import { notFound } from "next/navigation";
import { generateI18nStaticParams, getResources, getT } from "next-i18next/server";
import { preloadWebsiteNamespaces } from "@/lib/i18n/preloadNamespaces.server";
import { WebsiteI18nProvider } from "@/lib/i18n/WebsiteI18nProvider";

export function generateStaticParams() {
  return generateI18nStaticParams();
}

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ lng: string }>;
}>) {
  const { lng: rawLng } = await params;
  const normalized = rawLng.toLowerCase();
  if (!(SUPPORTED_LOCALES as readonly string[]).includes(normalized)) {
    notFound();
  }
  const locale = coerceSupportedLocale(normalized);

  await preloadWebsiteNamespaces(locale, ["website.shell"]);
  const { i18n } = await getT("common", { lng: locale });
  const resources = getResources(i18n);

  return (
    <WebsiteI18nProvider locale={locale as SupportedLocale} resources={resources}>
      {children}
    </WebsiteI18nProvider>
  );
}

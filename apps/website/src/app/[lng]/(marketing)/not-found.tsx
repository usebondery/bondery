import type { Metadata } from "next";
import { NotFoundView } from "@/components/not-found-view";
import { getWebsiteNotFoundTranslations } from "@/lib/i18n/generated/hooks.server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getWebsiteNotFoundTranslations();
  return {
    description: t("Description"),
    robots: {
      follow: false,
      index: false,
    },
    title: t("Title"),
  };
}

export default function Page() {
  return <NotFoundView />;
}

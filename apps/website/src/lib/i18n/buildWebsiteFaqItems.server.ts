import "server-only";

import type { FaqItem } from "@/components/landing/Faq";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";

const SELF_HOST_DOCS_HREF = "/docs/deploy/installation";

export async function buildWebsiteFaqItems(): Promise<FaqItem[]> {
  const t = await getWebsiteLandingTranslations("Faq.Items");
  return [
    { answer: t("WhatIs.Answer"), question: t("WhatIs.Question") },
    { answer: t("Free.Answer"), question: t("Free.Question") },
    { answer: t("Private.Answer"), question: t("Private.Question") },
    {
      answer: t("SelfHost.Answer"),
      docsHref: SELF_HOST_DOCS_HREF,
      docsLinkLabel: t("SelfHost.DocsLinkLabel"),
      question: t("SelfHost.Question"),
    },
  ];
}

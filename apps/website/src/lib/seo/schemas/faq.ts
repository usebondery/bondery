import type { FAQPage, WithContext } from "schema-dts";
import type { FaqItem } from "@/components/landing/Faq";

function buildFaqSchema(items: readonly FaqItem[]): WithContext<FAQPage> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
      name: item.question,
    })),
  };
}

export { buildFaqSchema };

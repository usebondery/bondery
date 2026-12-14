import blog from "@bondery/translations/locales/en/platform/website/WebsiteBlog.json" with {
  type: "json",
};
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};

/**
 * Small label above the title on an OG card. Both come from the English-only website catalogs,
 * so a label has one source and an image never hard-codes one.
 */
export const OG_SUBTYPES = {
  blog: blog.Title,
  docs: docs.Og.Subtype,
} as const;

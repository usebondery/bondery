import { WEBSITE_ROUTES } from "@bondery/helpers";
import { SUPPORTED_LOCALES } from "@bondery/schemas/locale";
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getLocalizedPath } from "next-i18next";
import { getAllPosts } from "@/app/blog/_lib";
import { routing } from "@/i18n.routing";
import { BLOG_CATEGORIES } from "@/lib/blog/categories";
import { listFolderSlugs } from "@/lib/docs-folders";
import { isPublishedDocsPage } from "@/lib/docs-visibility";
import { getWebsiteUrl, requireEnv } from "@/lib/env";
import { buildLanguageAlternates } from "@/lib/seo/locale-metadata";
import { getFilteredPageTree, source } from "@/lib/source";

function localizedMarketingEntries(
  origin: string,
  internalPath: "/" | "/contact",
  priority: number,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
  now: Date,
): MetadataRoute.Sitemap {
  const languages: Record<string, string> = {};
  for (const [locale, relative] of Object.entries(buildLanguageAlternates(internalPath))) {
    languages[locale] = `${origin}${relative}`;
  }

  return SUPPORTED_LOCALES.map((locale) => ({
    alternates: { languages },
    changeFrequency,
    lastModified: now,
    priority,
    url: `${origin}${getLocalizedPath(internalPath, locale, routing)}`,
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = requireEnv("BONDERY_PUBLIC_WEBSITE_URL", getWebsiteUrl());
  const now = new Date();

  const blogCategoryEntries: MetadataRoute.Sitemap = BLOG_CATEGORIES.map((cat) => ({
    changeFrequency: "weekly" as const,
    lastModified: now,
    priority: 0.7,
    url: `${origin}/blog/${cat}`,
  }));

  const blogPostEntries: MetadataRoute.Sitemap = getAllPosts().map((post) => ({
    changeFrequency: "monthly" as const,
    lastModified: new Date(post.date),
    priority: 0.8,
    url: `${origin}/blog/${post.category}/${post.slug}`,
  }));

  const docEntries: MetadataRoute.Sitemap = source
    .getPages()
    .filter(isPublishedDocsPage)
    .map((page) => ({
      changeFrequency: "weekly" as const,
      lastModified: now,
      priority: 0.6,
      url: `${origin}${page.url}`,
    }));

  const docPageUrls = new Set(docEntries.map((entry) => entry.url));

  const folderEntries: MetadataRoute.Sitemap = listFolderSlugs(
    getFilteredPageTree().children,
    new Set(source.getPages().map((page) => page.slugs.join("/"))),
  )
    .map((slug) => `${origin}/docs/${slug.join("/")}`)
    .filter((url) => !docPageUrls.has(url))
    .map((url) => ({
      changeFrequency: "weekly" as const,
      lastModified: now,
      priority: 0.6,
      url,
    }));

  return [
    ...localizedMarketingEntries(origin, "/", 1, "monthly", now),
    ...localizedMarketingEntries(origin, "/contact", 0.8, "monthly", now),
    {
      changeFrequency: "yearly",
      lastModified: now,
      priority: 0.5,
      url: `${origin}${WEBSITE_ROUTES.PRIVACY}`,
    },
    {
      changeFrequency: "yearly",
      lastModified: now,
      priority: 0.5,
      url: `${origin}${WEBSITE_ROUTES.TERMS}`,
    },
    {
      changeFrequency: "yearly",
      lastModified: now,
      priority: 0.5,
      url: `${origin}${WEBSITE_ROUTES.SECURITY}`,
    },
    ...docEntries,
    ...folderEntries,
    ...blogCategoryEntries,
    ...blogPostEntries,
  ];
}

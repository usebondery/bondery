import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { readWebappPublicUrls } from "@/lib/platform/runtimeConfig.server";

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  const { webappUrl } = readWebappPublicUrls();

  return {
    rules: {
      disallow: ["/api/", "/app/", "*"],
      userAgent: "*",
    },
    sitemap: `${webappUrl}/sitemap.xml`,
  };
}

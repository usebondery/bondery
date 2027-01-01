import { GITHUB_REPO_URL } from "@bondery/helpers";
import { readJson } from "@bondery/helpers/boundary";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { hrefAssert } from "@bondery/mantine-next";
import { getLocalizedPath } from "next-i18next";
import { z } from "zod";
import { routing } from "@/i18n.routing";
import { WEBAPP_URL } from "@/lib/config";
import { resolveMarketingLocale } from "@/lib/i18n/resolveMarketingLocale.server";
import { HeaderClient } from "./HeaderClient";
import { LANDING_SECTION_IDS } from "./sectionIds";

const FALLBACK_STARS = 3;

/** The header waits for the count, so a slow GitHub gives the fallback instead. */
const GITHUB_TIMEOUT_MS = 5000;

const githubRepoSchema = z.object({ stargazers_count: z.number() });

/**
 * Fetches GitHub stars for the configured repository using Next.js fetch cache.
 * Falls back to a default value when the API is unavailable.
 */
async function getGithubStars(): Promise<number> {
  try {
    const response = await fetchWithDeadline(
      GITHUB_REPO_URL,
      { next: { revalidate: 3600 } },
      { timeoutMs: GITHUB_TIMEOUT_MS },
    );

    if (!response.ok) {
      return FALLBACK_STARS;
    }

    const repo = await readJson(response, githubRepoSchema, "GitHub repository");
    return repo.stargazers_count;
  } catch {
    return FALLBACK_STARS;
  }
}

export async function Header() {
  const lng = await resolveMarketingLocale();
  const homeBase = getLocalizedPath("/", lng, routing);
  const initialStars = await getGithubStars();
  return (
    <HeaderClient
      featuresHref={hrefAssert(`${homeBase}#${LANDING_SECTION_IDS.features}`)}
      initialStars={initialStars}
      pricingHref={hrefAssert(`${homeBase}#${LANDING_SECTION_IDS.pricing}`)}
      webappUrl={WEBAPP_URL}
    />
  );
}

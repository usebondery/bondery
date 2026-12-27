import { SOCIAL_PLATFORM_URL_DETAILS } from "#globals/social-platform-urls.js";
import { isUrlOnDomain } from "#security/host-match.js";
import { normalizeWebsiteUrl } from "#socials/normalize-website-url.js";
import { extractUsername, socialPlatforms } from "#socials/socials-helpers.js";

const SOCIAL_WEB_PLATFORMS = ["linkedin", "instagram", "facebook"] as const;

/** The social and website fields of an imported contact that a web page URL can fill. */
export interface WebPageFields {
  facebook: string | null;
  instagram: string | null;
  linkedin: string | null;
  website: string | null;
}

/**
 * Files an imported web page URL under a social handle (LinkedIn, Instagram, Facebook) or the
 * website. The first value of each field wins.
 *
 * A URL that is not a social profile goes through `normalizeWebsiteUrl`, the check the app applies
 * to a website typed by hand. A value that fails it (`web`, `web.`) is dropped, never stored.
 */
export function applyWebPage(fields: WebPageFields, url: string): void {
  const trimmedUrl = url.trim();
  if (!trimmedUrl) {
    return;
  }

  for (const platform of SOCIAL_WEB_PLATFORMS) {
    const platformConfig = socialPlatforms[platform];
    const { domain } = SOCIAL_PLATFORM_URL_DETAILS[platform];
    if (!(isUrlOnDomain(trimmedUrl, domain) && platformConfig?.urlPattern.test(trimmedUrl))) {
      continue;
    }
    if (fields[platform] === null) {
      fields[platform] = extractUsername(platform, trimmedUrl) || trimmedUrl;
    }
    return;
  }

  if (fields.website !== null) {
    return;
  }
  const website = normalizeWebsiteUrl(trimmedUrl);
  if (website) {
    fields.website = website;
  }
}

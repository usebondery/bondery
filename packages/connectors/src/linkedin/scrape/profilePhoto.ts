import { getTopcard } from "#linkedin/scrape/sduiProfile.js";
import { S } from "#linkedin/scrape/selectors.js";

const PROFILE_PHOTO_URL_RE = /profile|displayphoto|shrink/iu;

/**
 * Extracts the profile photo URL from the SDUI topcard.
 */
export function extractProfilePhotoUrl(doc: Document): string | null {
  const topcard = getTopcard(doc);
  if (!topcard) {
    return null;
  }

  const displayPhoto = topcard.querySelector<HTMLImageElement>(S.profilePhotoImage.selector);
  if (displayPhoto?.src && !displayPhoto.src.includes("data:image")) {
    return displayPhoto.src;
  }

  for (const img of topcard.querySelectorAll<HTMLImageElement>(S.anyImage.selector)) {
    if (img.src && !img.src.includes("data:image") && PROFILE_PHOTO_URL_RE.test(img.src)) {
      return img.src;
    }
  }

  return null;
}

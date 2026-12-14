import { parseInstagramUsername } from "@bondery/helpers/instagram/parseInstagramUsername";
import { getAddressPlace, type NetworkMetaPayload } from "#instagram/profile/networkMeta.js";
import { BIO_SELECTORS, profilePhotoSelector, S } from "#instagram/selectors.js";
import { firstNonEmpty, nonEmpty } from "#shared/text.js";

/** What the connector reads from an Instagram profile page. It maps onto the add-person payload. */
interface InstagramProfileSnapshot {
  displayName: string;
  firstName: string;
  handle: string;
  headline?: string;
  lastName?: string;
  location?: string;
  middleName?: string;
  notes?: string;
  platform: "instagram";
  profileImageUrl?: string;
}

/** The first bio selector that matches an element with text decides the bio. */
function readBioFromDocument(doc: Document): string | undefined {
  for (const { selector } of BIO_SELECTORS) {
    const value = doc.querySelector(selector)?.textContent?.trim();
    if (value) {
      return value;
    }
  }
  return undefined;
}

/**
 * Reads an Instagram profile from the page and from the network meta the interceptor caught.
 * This is the one place that merges the two sources.
 *
 * Precedence: network meta first, then the page. The meta is ignored when it belongs to another
 * username, because Instagram is a single-page app and the interceptor can hold the previous
 * profile's response while the page already shows the next one.
 * - display name: meta, then the name element on the page, then the username;
 * - bio: meta description, then the page's bio selectors in order;
 * - photo: meta, then the profile picture element on the page;
 * - category and address: meta only.
 *
 * @param doc The Instagram page.
 * @param username The profile's username, read from the URL.
 * @param meta The last meta the interceptor caught, or `null`.
 */
function readInstagramProfile(
  doc: Document,
  username: string,
  meta: NetworkMetaPayload | null,
): InstagramProfileSnapshot {
  const ownMeta = meta?.username === username ? meta : null;

  const nameElement = doc.querySelector(S.profileName.selector);
  const displayName =
    firstNonEmpty(ownMeta?.displayName, nameElement?.textContent?.trim()) ?? username;
  const parsedName = parseInstagramUsername({ displayName, username });

  const photo = doc.querySelector<HTMLImageElement>(profilePhotoSelector(username).selector);

  return {
    displayName,
    firstName: parsedName.firstName,
    handle: username,
    headline: nonEmpty(ownMeta?.category),
    lastName: nonEmpty(parsedName.lastName),
    location: getAddressPlace(ownMeta),
    middleName: nonEmpty(parsedName.middleName),
    notes: nonEmpty(ownMeta?.description) ?? readBioFromDocument(doc),
    platform: "instagram",
    profileImageUrl: firstNonEmpty(ownMeta?.photoUrl, photo?.src),
  };
}

export type { InstagramProfileSnapshot };
export { readInstagramProfile };

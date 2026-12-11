/**
 * URL layout of the CardDAV tree and the functions that read and write it.
 *
 *   /dav/                                          root
 *   /dav/principals/{userId}/                      principal
 *   /dav/addressbooks/{userId}/                    address-book home
 *   /dav/addressbooks/{userId}/bondery/            the address book
 *   /dav/addressbooks/{userId}/bondery/{name}.vcf  a card
 *
 * A path that names another user resolves to `null`, the same as a path that does not exist, so
 * a caller cannot tell a foreign resource from a missing one.
 */

import { API_ROUTES } from "@bondery/helpers";
import { CARDDAV_LIMITS } from "@bondery/schemas";

const ADDRESS_BOOK_SLUG = "bondery";
const CARD_SUFFIX = ".vcf";
/** Base for reading an href that is a bare path. The host of an absolute href never matters. */
const HREF_BASE = "https://dav.invalid";

type DavResource =
  | { kind: "root" }
  | { kind: "principal" }
  | { kind: "home" }
  | { kind: "addressbook" }
  | { kind: "card"; name: string };

function decodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** Splits the part after `/dav` into decoded segments. Null for an empty or bad segment. */
function readSegments(rest: string): { isCollectionPath: boolean; segments: string[] } | null {
  const parts = rest.slice(1).split("/");
  const isCollectionPath = parts.at(-1) === "";
  if (isCollectionPath) {
    parts.pop();
  }

  const segments: string[] = [];
  for (const part of parts) {
    const decoded = part === "" ? null : decodeSegment(part);
    if (decoded === null) {
      return null;
    }
    segments.push(decoded);
  }
  return { isCollectionPath, segments };
}

function isCardName(name: string): boolean {
  return (
    name.length > CARD_SUFFIX.length &&
    name.length <= CARDDAV_LIMITS.cardNameMaxLength &&
    name.endsWith(CARD_SUFFIX) &&
    !name.includes("/")
  );
}

/**
 * Maps a request path to a resource of the signed-in user. Collections accept a path with or
 * without the trailing slash. A card does not accept one.
 *
 * @param pathname Path without the query string, still percent-encoded.
 * @param userId The authenticated device's user.
 */
function resolveDavResource(pathname: string, userId: string): DavResource | null {
  const prefix = API_ROUTES.DAV;
  if (pathname !== prefix && !pathname.startsWith(`${prefix}/`)) {
    return null;
  }
  const rest = pathname.slice(prefix.length);
  if (rest === "" || rest === "/") {
    return { kind: "root" };
  }

  const parsed = readSegments(rest);
  if (!parsed) {
    return null;
  }
  const { isCollectionPath, segments } = parsed;
  const [area, owner, book, name, ...extra] = segments;
  if (owner !== userId || extra.length > 0) {
    return null;
  }

  if (area === "principals") {
    return book === undefined ? { kind: "principal" } : null;
  }
  if (area !== "addressbooks") {
    return null;
  }
  if (book === undefined) {
    return { kind: "home" };
  }
  if (book !== ADDRESS_BOOK_SLUG) {
    return null;
  }
  if (name === undefined) {
    return { kind: "addressbook" };
  }
  return !isCollectionPath && isCardName(name) ? { kind: "card", name } : null;
}

/** The path part of an href a client sent. Hrefs may be absolute URLs or paths. */
function pathnameOfHref(href: string): string | null {
  try {
    return new URL(href, HREF_BASE).pathname;
  } catch {
    return null;
  }
}

function rootHref(): string {
  return `${API_ROUTES.DAV}/`;
}

function principalHref(userId: string): string {
  return `${API_ROUTES.DAV}/principals/${encodeURIComponent(userId)}/`;
}

function homeHref(userId: string): string {
  return `${API_ROUTES.DAV}/addressbooks/${encodeURIComponent(userId)}/`;
}

function addressBookHref(userId: string): string {
  return `${homeHref(userId)}${ADDRESS_BOOK_SLUG}/`;
}

function cardHref(userId: string, name: string): string {
  return `${addressBookHref(userId)}${encodeURIComponent(name)}`;
}

/** The canonical href of a resolved resource. */
function hrefOfResource(resource: DavResource, userId: string): string {
  switch (resource.kind) {
    case "root":
      return rootHref();
    case "principal":
      return principalHref(userId);
    case "home":
      return homeHref(userId);
    case "addressbook":
      return addressBookHref(userId);
    case "card":
      return cardHref(userId, resource.name);
    default:
      return rootHref();
  }
}

export type { DavResource };
export {
  addressBookHref,
  cardHref,
  homeHref,
  hrefOfResource,
  pathnameOfHref,
  principalHref,
  resolveDavResource,
  rootHref,
};

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { NextRequest } from "next/server";
import { LOCALIZED_INTERNAL_PATHS } from "@/i18n.routing";
import { isLocalizedPath } from "@/lib/i18n/proxy-locale";
import { proxy } from "../../proxy.js";

const APP_DIR = fileURLToPath(new URL("../../app", import.meta.url));
const LNG_DIR = join(APP_DIR, "[lng]");

/** `[lng]` is scanned on its own. The proxy matcher excludes `/api`, so the proxy never sees it. */
const APP_ROOT_SKIPPED: ReadonlySet<string> = new Set(["[lng]", "api"]);
const ROUTE_FILE_RE = /^(?:page|route)\.(?:tsx?|jsx?|mdx?)$/u;
const DYNAMIC_METADATA_RE =
  /^(?:sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon)\.(?:tsx?|jsx?)$/u;
const STATIC_METADATA_RE =
  /^(?:(?:opengraph-image|twitter-image|icon|apple-icon)\.(?:png|jpe?g|gif|svg|ico|webp)|favicon\.ico|manifest\.(?:json|webmanifest)|robots\.txt|sitemap\.xml)$/u;
/** An image metadata file belongs to the page folder that holds it. It adds no localized path. */
const IMAGE_METADATA_RE = /^(?:opengraph|twitter)-image\.(?:tsx?|jsx?)$/u;
const ROUTE_GROUP_RE = /^\(.+\)$/u;
const DYNAMIC_SEGMENT_RE = /^\[.+\]$/u;

/**
 * URL that Next serves for a root-level metadata file, or undefined for any
 * other file. Dynamic files (`sitemap.ts`) and static files (`icon.png`) map
 * differently, as described in the Next.js metadata file conventions.
 */
function metadataUrl(fileName: string): `/${string}` | undefined {
  if (DYNAMIC_METADATA_RE.test(fileName)) {
    const base = fileName.slice(0, fileName.lastIndexOf("."));
    if (base === "sitemap") {
      return "/sitemap.xml";
    }
    if (base === "robots") {
      return "/robots.txt";
    }
    if (base === "manifest") {
      return "/manifest.webmanifest";
    }
    return `/${base}`;
  }
  if (STATIC_METADATA_RE.test(fileName)) {
    return `/${fileName}`;
  }
  return undefined;
}

/** True when the folder, outside private folders, holds a page, a route handler, or dynamic metadata. */
function holdsRoute(directory: string): boolean {
  return readdirSync(directory, { withFileTypes: true }).some((entry) => {
    if (entry.isDirectory()) {
      return !entry.name.startsWith("_") && holdsRoute(join(directory, entry.name));
    }
    return ROUTE_FILE_RE.test(entry.name) || DYNAMIC_METADATA_RE.test(entry.name);
  });
}

/**
 * Collects the first URL segment of every route under `directory`, plus root metadata URLs.
 * Route groups add no URL segment, so they are entered transparently. A page or route handler
 * at the top (or in a route group at the top) serves `/`.
 *
 * Inside `[lng]` an `opengraph-image` file is not a route of its own: the proxy passes its URL
 * through (see `isLocaleMetadataImagePath`), and the page next to it is what `routing` lists.
 *
 * Skipped: private `_` folders, the `[lng]` subtree at the app root (scanned on its own), and the
 * top-level `api` folder (the proxy matcher excludes `/api`, so the proxy never sees it).
 */
function collectTopLevelUrls(directory: string, urls: Set<string>): void {
  const isAppRoot = directory === APP_DIR;
  const isInsideLng = directory.startsWith(LNG_DIR);
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      if (isInsideLng && IMAGE_METADATA_RE.test(entry.name)) {
        continue;
      }
      const url = ROUTE_FILE_RE.test(entry.name) ? "/" : metadataUrl(entry.name);
      if (url) {
        urls.add(url);
      }
    } else if (!entry.name.startsWith("_") && !(isAppRoot && APP_ROOT_SKIPPED.has(entry.name))) {
      collectFolderUrl(join(directory, entry.name), entry.name, urls);
    }
  }
}

/** A folder is a route group (entered transparently) or a first URL segment. */
function collectFolderUrl(path: string, name: string, urls: Set<string>): void {
  if (ROUTE_GROUP_RE.test(name)) {
    collectTopLevelUrls(path, urls);
    return;
  }
  assert.equal(
    DYNAMIC_SEGMENT_RE.test(name),
    false,
    `Top-level dynamic segment ${name} would catch every URL. This test cannot map it to a prefix.`,
  );
  if (holdsRoute(path)) {
    urls.add(`/${name}`);
  }
}

/** First URL segments of the routes outside `[lng]`, and of the routes inside it. */
function collectRoutes(): { inside: string[]; outside: string[] } {
  const outside = new Set<string>();
  collectTopLevelUrls(APP_DIR, outside);
  const inside = new Set<string>();
  collectTopLevelUrls(LNG_DIR, inside);
  const sort = (urls: Set<string>) => [...urls].sort((a, b) => a.localeCompare(b));
  return { inside: sort(inside), outside: sort(outside) };
}

function proxyResponseFor(pathname: string) {
  return proxy(new NextRequest(new URL(pathname, "https://www.example.test")));
}

describe("localized paths and the routes under src/app", () => {
  const { inside, outside } = collectRoutes();

  it("finds the routes this test is meant to guard", () => {
    for (const expected of ["/sitemap.xml", "/robots.txt", "/opengraph-image", "/about", "/docs"]) {
      assert.equal(outside.includes(expected), true, `expected the app scan to find ${expected}`);
    }
    for (const expected of ["/", "/contact"]) {
      assert.equal(inside.includes(expected), true, `expected the [lng] scan to find ${expected}`);
    }
    assert.equal(outside.includes("/api"), false);
    assert.equal(outside.includes("/"), false, "a page outside [lng] must not serve /");
  });

  it("registers every route under [lng], and only those, in LOCALIZED_INTERNAL_PATHS", () => {
    const registered = [...LOCALIZED_INTERNAL_PATHS].sort((a, b) => a.localeCompare(b));

    assert.deepEqual(
      inside,
      registered,
      `src/app/[lng] serves ${inside.join(", ")}, but LOCALIZED_INTERNAL_PATHS in src/i18n.routing.ts holds ${registered.join(", ")}. A page under [lng] needs a key in routing.pathnames, so the proxy rewrites its URL there. A key with no page under [lng] must go. A page that is not localized belongs outside [lng].`,
    );
  });

  it("treats every route outside [lng] as not localized", () => {
    const localized = outside.filter(isLocalizedPath);

    assert.deepEqual(
      localized,
      [],
      `isLocalizedPath returns true for ${localized.join(", ")}, so the i18n proxy would rewrite these routes under /[lng], where no page exists (404). Rename the route so its first segment is not a locale code, or move it under [lng].`,
    );
  });

  it("passes every route outside [lng] through the proxy with no rewrite or redirect", () => {
    const changed = outside.filter((url) => {
      const response = proxyResponseFor(url);
      return (
        response.headers.has("x-middleware-rewrite") ||
        response.headers.has("location") ||
        response.headers.get("x-middleware-next") !== "1"
      );
    });

    assert.deepEqual(
      changed,
      [],
      `The proxy rewrites or redirects these routes: ${changed.join(", ")}. A route outside [lng] must pass through untouched.`,
    );
  });
});

describe("isLocalizedPath", () => {
  it("is true for the home page and for each internal localized path and its children", () => {
    assert.equal(isLocalizedPath("/"), true);
    assert.equal(isLocalizedPath("/contact"), true);
    assert.equal(isLocalizedPath("/contact/"), true);
    assert.equal(isLocalizedPath("/contact/opengraph-image"), true);
  });

  it("is true for a path with a locale prefix, the default locale included", () => {
    assert.equal(isLocalizedPath("/cs"), true);
    assert.equal(isLocalizedPath("/de/kontakt"), true);
    assert.equal(isLocalizedPath("/en"), true);
    assert.equal(isLocalizedPath("/en/contact"), true);
    assert.equal(isLocalizedPath("/de/docs/x"), true);
  });

  it("reads the locale segment as next-i18next does: any case, with a region or script", () => {
    assert.equal(isLocalizedPath("/CS"), true);
    assert.equal(isLocalizedPath("/cs-CZ"), true);
    assert.equal(isLocalizedPath("/en-gb/contact"), true);
    assert.equal(isLocalizedPath("/zh-hant-tw"), false, "zh is not a supported locale");
    assert.equal(isLocalizedPath("/pt-latn-br"), true);
  });

  it("is false for a route that only looks like a locale", () => {
    assert.equal(isLocalizedPath("/it-jobs"), false);
    assert.equal(isLocalizedPath("/my-account"), false);
    assert.equal(isLocalizedPath("/og"), false);
    assert.equal(isLocalizedPath("/app"), false);
  });

  it("is false for the image route of a page under [lng], at the URL Next.js emits in og:image", () => {
    for (const path of [
      "/en/opengraph-image-k36u8f",
      "/cs/opengraph-image-k36u8f",
      "/en/contact/opengraph-image-395rii",
      "/cs/contact/opengraph-image-395rii",
      "/ru/contact/opengraph-image",
      "/de/twitter-image-abc123",
    ]) {
      assert.equal(isLocalizedPath(path), false, path);
    }
  });

  it("stays true for the unprefixed image route and for a page whose name only looks like an image", () => {
    assert.equal(isLocalizedPath("/contact/opengraph-image-395rii"), true);
    assert.equal(isLocalizedPath("/cs/opengraph-image-k36u8f/extra"), true);
    assert.equal(isLocalizedPath("/en/contact"), true);
    assert.equal(isLocalizedPath("/cs/kontakt/opengraph-images"), true);
  });

  it("is false for a route outside [lng] and for an unprefixed translated slug", () => {
    for (const path of [
      "/docs",
      "/docs/getting-started",
      "/blog/updates",
      "/privacy",
      "/sitemap.xml",
      "/robots.txt",
      "/oauth/consent",
      "/.well-known/security.txt",
      "/kontakt",
      "/contactless",
      "/brand-new-route",
    ]) {
      assert.equal(isLocalizedPath(path), false, path);
    }
  });
});

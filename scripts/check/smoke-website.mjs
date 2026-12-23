/**
 * Fetch every public URL of a running website and fail when one does not answer 200.
 *
 * Why it exists: the website renders on request (CSP nonce, `connection()`), so a build proves
 * nothing about a page that throws or a route that does not exist. Three beta bugs passed every
 * check for that reason: an unknown docs icon answered `/docs/...` with 500, the i18n proxy
 * rewrote `/sitemap.xml` and the image routes under `/[lng]` (404), and a folder with no
 * `meta.json` node answered `/docs/deploy` with 404. Only a request shows them.
 *
 * What it does:
 * 1. Fetches `/robots.txt` and `/sitemap.xml`, and reads every `<loc>` from the sitemap.
 * 2. Replaces the origin of each URL with `--base`. The sitemap holds the origin of
 *    `BONDERY_PUBLIC_WEBSITE_URL`, which differs from the address under test.
 * 3. Fetches each URL with GET and no redirect handling. A redirect in the sitemap is a finding.
 * 4. Fetches the `.md` form of every docs URL that `/llms.txt` links. See `markdownUrlFor` for
 *    why that list, and not the sitemap, decides which URLs have a `.md` route.
 * 5. Fetches the extra paths the sitemap does not list but the site serves: `/opengraph-image`,
 *    `/bimi.svg` and `/llms.txt`. `/oauth/consent` is left out on purpose: it redirects to a target that
 *    depends on the query string, so no fixed request has a stable answer.
 *
 * 6. Checks the CSP nonce on every page that answers 200 with `text/html`. When the response
 *    `Content-Security-Policy` header has a `'nonce-<value>'` in `script-src`, every executable
 *    inline `<script>` (no `src`, and a `type` that is empty, `module` or `text/javascript`) must
 *    carry `nonce="<value>"`. The enforced policy has no `'unsafe-inline'`, so a script without
 *    the nonce does not run. Data blocks such as `application/ld+json` are skipped. A header
 *    with no nonce skips the check. This caught the i18n proxy dropping `x-nonce` on `/docs`,
 *    `/blog` and the other ignored paths: the dark-mode script was blocked and the page
 *    flashed white on a hard reload. A build and a 200 status do not show it.
 *
 * 7. Checks the social image of every sitemap page that answers 200 with `text/html`. The page
 *    must carry exactly one `og:image`, a `twitter:card` of `summary_large_image`, and no
 *    `twitter:image` that differs from the `og:image`. The script then fetches the image URL the
 *    page names, on the origin under test. The URL must answer 200 itself (a crawler follows no
 *    redirect to a preview), with `Content-Type: image/webp` and a 1200x630 canvas read from the
 *    WebP header. This caught the home page that emitted no `og:image` at all, because a page
 *    `openGraph` object replaces the one of the root layout. A build and a 200 status do not show it.
 *
 * A URL is tried once more after a network error or a 5xx, never after a 404. The run never
 * stops at the first failure: it prints a summary and every failure, then exits 1.
 *
 * Usage:
 *   pnpm run smoke:website -- --base https://beta.usebondery.com
 *   pnpm run smoke:website -- --base http://localhost:26630 --limit 40
 *
 * Options:
 *   --base <url>           Origin to test. Required.
 *   --concurrency <n>      Parallel requests. Default 8.
 *   --timeout-ms <n>       Per-request timeout. Default 60000: a cold request took 30 s on beta.
 *   --limit <n>            Test an evenly spaced sample of n sitemap URLs, for a quick local run.
 *
 * The server under test needs `BONDERY_PUBLIC_WEBSITE_URL` set, or `/sitemap.xml` answers 500.
 */

import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { createCheck } from "./check-report.mjs";
import { decodeXmlEntities, parseAttributes } from "./html-markup.mjs";
import {
  describeImageSizeFailure,
  describeSocialTagFailures,
  parseSocialTags,
  SOCIAL_IMAGE,
} from "./social-image.mjs";

const DEFAULT_CONCURRENCY = 8;
const DEFAULT_TIMEOUT_MS = 60_000;
const BODY_SNIPPET_LENGTH = 200;
const PROGRESS_EVERY = 100;
const USAGE_EXIT_CODE = 2;

const LOC_RE = /<loc>\s*(?<url>[^<]+?)\s*<\/loc>/gu;
const LLMS_LINK_RE = /\]\((?<url>https?:\/\/[^)\s]+)\)/gu;
const WHITESPACE_RE = /\s+/gu;
const TRAILING_SLASH_RE = /\/+$/u;
const DOCS_PATH_RE = /^\/docs(?:\/|$)/u;
const SOURCE_SEPARATOR_RE = /\s+/u;
const NONCE_SOURCE_RE = /^'nonce-(?<nonce>.+)'$/u;
const HTML_CONTENT_TYPE_RE = /^text\/html\b/iu;
const JS_SCRIPT_TYPE_RE = /^(?:module|text\/javascript)?$/iu;
// The attribute group skips quoted values, so a `>` inside one does not end the tag early.
const SCRIPT_ELEMENT_RE =
  /(?<tag><script\b(?<attributes>(?:[^>"']|"[^"]*"|'[^']*')*)>)(?<content>[\s\S]*?)<\/script\s*>/giu;
const SCRIPT_SNIPPET_LENGTH = 80;
/**
 * Paths the sitemap does not list but the site serves, with the content type each must return.
 * `/llms.txt` is the third such path. It is fetched first because the `.md` rule reads it.
 * `contentType` is a prefix match.
 */
const EXTRA_PATHS = [
  { contentType: "image/", path: "/opengraph-image" },
  // The BIMI DNS record names this URL. Mailbox providers drop the logo when it does not answer.
  { contentType: "image/svg+xml", path: "/bimi.svg" },
];

/**
 * @typedef {object} Target
 * @property {string} url Absolute URL to fetch.
 * @property {string} label Short name used in a failure line.
 * @property {string} [contentType] Prefix the `Content-Type` header must start with.
 * @property {boolean} [wantBody] Read the body so the caller can parse it.
 * @property {boolean} [checkSocialImage] The target is a page whose social image must be checked.
 * @property {boolean} [isSocialImage] The target is a social image: check its WebP canvas size.
 */

/**
 * @typedef {object} Result
 * @property {number | null} status HTTP status, or null after a network error.
 * @property {string} contentType
 * @property {string} location `Location` header of a redirect, or an empty string.
 * @property {string} body Body of a 5xx response, of a 200 `text/html` response, or of any
 *   response when `wantBody` is set.
 * @property {string} csp `Content-Security-Policy` header, or an empty string.
 * @property {Uint8Array} bytes Body of a response fetched with `wantBytes`, or an empty array.
 * @property {string} error Network error message, or an empty string.
 */

/**
 * Every `<loc>` of a sitemap, with XML entities decoded.
 *
 * @param {string} xml
 * @returns {string[]}
 */
function parseSitemapLocs(xml) {
  return [...xml.matchAll(LOC_RE)].map((match) => decodeXmlEntities(match.groups?.url ?? ""));
}

/**
 * Same path and query on a different origin.
 *
 * @param {string} url Absolute URL from the sitemap.
 * @param {string} base Origin under test.
 * @returns {string}
 */
function rewriteOrigin(url, base) {
  const source = new URL(url);
  return new URL(`${source.pathname}${source.search}`, base).href;
}

/**
 * The `.md` URL of a docs URL, or null for a URL outside `/docs`.
 *
 * `/docs/<slug>.md` rewrites to `src/app/llms.mdx/docs/[[...slug]]/route.ts`, which answers 404
 * unless `source.getPage(slug)` finds a published page. The sitemap also lists folder URLs
 * (`/docs/deploy`) that have no page of their own, so a `.md` request for them is 404 by design.
 * The caller therefore asks only for URLs that `/llms.txt` links: that file is built from the
 * same page tree and links a page, and never a folder that has no page.
 *
 * @param {string} url
 * @returns {string | null}
 */
function markdownUrlFor(url) {
  const parsed = new URL(url);
  if (!DOCS_PATH_RE.test(parsed.pathname)) {
    return null;
  }
  const path = parsed.pathname.replace(TRAILING_SLASH_RE, "");
  return new URL(`${path}.md`, parsed.origin).href;
}

/**
 * Absolute docs URLs that `/llms.txt` links, on the origin under test.
 *
 * @param {string} text
 * @param {string} base
 * @returns {Set<string>}
 */
function parseLlmsDocsLinks(text, base) {
  const links = new Set();
  for (const match of text.matchAll(LLMS_LINK_RE)) {
    const url = rewriteOrigin(match.groups?.url ?? "", base);
    if (DOCS_PATH_RE.test(new URL(url).pathname)) {
      links.add(url.replace(TRAILING_SLASH_RE, ""));
    }
  }
  return links;
}

/**
 * `count` items spread evenly over `items`, in order. A prefix would test only the marketing
 * pages, which come first in the sitemap.
 *
 * @template T
 * @param {T[]} items
 * @param {number} count
 * @returns {T[]}
 */
function sampleEvenly(items, count) {
  if (count >= items.length) {
    return items;
  }
  const step = items.length / count;
  return Array.from({ length: count }, (_, index) => items[Math.floor(index * step)]);
}

/**
 * @param {string} text
 * @returns {string}
 */
function snippet(text) {
  return text.replace(WHITESPACE_RE, " ").trim().slice(0, BODY_SNIPPET_LENGTH);
}

/**
 * One GET with no redirect handling and a timeout. Never throws: a network error is a result.
 *
 * @param {string} url
 * @param {{ timeoutMs: number, wantBody: boolean, wantBytes?: boolean }} options
 * @returns {Promise<Result>}
 */
async function fetchOnce(url, { timeoutMs, wantBody, wantBytes = false }) {
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const contentType = response.headers.get("content-type") ?? "";
    const isServerError = response.status >= 500;
    // Only an HTML page can hold an inline script, so no other response body is read for the nonce.
    const isHtmlPage = response.status === 200 && HTML_CONTENT_TYPE_RE.test(contentType);
    let body = "";
    let bytes = new Uint8Array();
    if (wantBytes) {
      bytes = new Uint8Array(await response.arrayBuffer());
    } else if (wantBody || isServerError || isHtmlPage) {
      body = await response.text();
    } else {
      await response.body?.cancel();
    }
    return {
      body,
      bytes,
      contentType,
      csp: response.headers.get("content-security-policy") ?? "",
      error: "",
      location: response.headers.get("location") ?? "",
      status: response.status,
    };
  } catch (error) {
    return {
      body: "",
      bytes: new Uint8Array(),
      contentType: "",
      csp: "",
      error: error instanceof Error ? error.message : String(error),
      location: "",
      status: null,
    };
  }
}

/**
 * A request, repeated once after a network error or a 5xx. A 404 is final.
 *
 * @param {string} url
 * @param {{ timeoutMs: number, wantBody: boolean, wantBytes?: boolean }} options
 * @returns {Promise<Result>}
 */
async function fetchWithRetry(url, options) {
  const first = await fetchOnce(url, options);
  const retryable = first.status === null || first.status >= 500;
  return retryable ? fetchOnce(url, options) : first;
}

/**
 * Why a result is a failure, or null when it passes.
 *
 * @param {Target} target
 * @param {Result} result
 * @returns {string | null}
 */
function describeFailure(target, result) {
  const where = `${target.url} (${target.label})`;
  if (result.status === null) {
    return `${where}: no response. ${result.error}`;
  }
  if (result.status >= 300 && result.status < 400) {
    return `${where}: HTTP ${result.status}, redirect to ${result.location || "(no Location header)"}. Public URLs must answer 200.`;
  }
  if (result.status >= 500) {
    return `${where}: HTTP ${result.status}. Body: ${snippet(result.body) || "(empty)"}`;
  }
  if (result.status !== 200) {
    return `${where}: HTTP ${result.status}, expected 200.`;
  }
  if (target.contentType && !result.contentType.toLowerCase().startsWith(target.contentType)) {
    return `${where}: Content-Type "${result.contentType}", expected "${target.contentType}...".`;
  }
  return null;
}

/**
 * Every nonce that the `script-src` directive of a policy allows.
 *
 * @param {string} csp
 * @returns {string[]}
 */
function scriptSrcNonces(csp) {
  /** @type {string[]} */
  const nonces = [];
  for (const directive of csp.split(";")) {
    const [name, ...sources] = directive.trim().split(SOURCE_SEPARATOR_RE);
    if (name?.toLowerCase() !== "script-src") {
      continue;
    }
    for (const source of sources) {
      const nonce = source.match(NONCE_SOURCE_RE)?.groups?.nonce;
      if (nonce) {
        nonces.push(nonce);
      }
    }
  }
  return nonces;
}

/**
 * Executable inline scripts of an HTML page that the policy would block: the policy allows a
 * nonce in `script-src`, and the script does not carry it. An empty list when the policy has no
 * nonce.
 *
 * An executable script has no `src` and a `type` that is empty, `module` or `text/javascript`.
 * Other types (`application/ld+json`, `speculationrules`) are data and never run.
 *
 * @param {string} html
 * @param {string} csp `Content-Security-Policy` header of the same response.
 * @returns {{ excerpt: string, hasNonce: boolean }[]} `excerpt` is the first characters of the script.
 */
function findScriptsWithoutNonce(html, csp) {
  const allowed = scriptSrcNonces(csp);
  if (allowed.length === 0) {
    return [];
  }
  /** @type {{ excerpt: string, hasNonce: boolean }[]} */
  const offenders = [];
  for (const match of html.matchAll(SCRIPT_ELEMENT_RE)) {
    const attributes = parseAttributes(match.groups?.attributes ?? "");
    const isInline = attributes.get("src") === undefined;
    if (!isInline || !JS_SCRIPT_TYPE_RE.test((attributes.get("type") ?? "").trim())) {
      continue;
    }
    const nonce = attributes.get("nonce");
    if (nonce !== undefined && allowed.includes(nonce)) {
      continue;
    }
    offenders.push({
      excerpt: `${match.groups?.tag ?? ""}${match.groups?.content ?? ""}`
        .replace(WHITESPACE_RE, " ")
        .trim()
        .slice(0, SCRIPT_SNIPPET_LENGTH),
      hasNonce: nonce !== undefined,
    });
  }
  return offenders;
}

/**
 * One failure line per inline script that the page's own policy blocks. Empty for a response that
 * is not a 200 HTML page.
 *
 * @param {Target} target
 * @param {Result} result
 * @returns {string[]}
 */
function describeNonceFailures(target, result) {
  if (result.status !== 200 || !HTML_CONTENT_TYPE_RE.test(result.contentType)) {
    return [];
  }
  return findScriptsWithoutNonce(result.body, result.csp).map(
    ({ hasNonce, excerpt }) =>
      `${target.url} (${target.label}): inline script ${hasNonce ? "has a nonce that the Content-Security-Policy header does not list" : "has no nonce attribute"}, so the browser blocks it: ${excerpt}`,
  );
}

/**
 * Run `worker` over `items` with at most `concurrency` calls in flight.
 *
 * @template T
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T) => Promise<void>} worker
 */
async function runPool(items, concurrency, worker) {
  let next = 0;
  const lanes = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      // A lane takes one item at a time on purpose: the pool size is the request concurrency.
      // biome-ignore lint/performance/noAwaitInLoops: sequential within a lane, parallel across lanes.
      await worker(item);
    }
  });
  await Promise.all(lanes);
}

/**
 * A visitor that fetches targets, records every failure, and counts requests. It owns the set of
 * image URLs already fetched, so an image that several pages name is fetched and reported once.
 *
 * @param {{ base: string, timeoutMs: number }} options
 */
function createVisitor({ base, timeoutMs }) {
  /** @type {string[]} */
  const failures = [];
  const seenImages = new Set();
  let checked = 0;

  /**
   * @param {Target} target
   * @returns {Promise<Result>}
   */
  async function visit(target) {
    const result = await fetchWithRetry(target.url, {
      timeoutMs,
      wantBody: target.wantBody ?? false,
      wantBytes: target.isSocialImage ?? false,
    });
    checked += 1;
    const failure =
      describeFailure(target, result) ??
      (target.isSocialImage
        ? describeImageSizeFailure(`${target.url} (${target.label})`, result.bytes)
        : null);
    if (failure) {
      failures.push(failure);
    } else {
      failures.push(...describeNonceFailures(target, result));
      if (target.checkSocialImage) {
        await checkSocialImage(target.url, result.body);
      }
    }
    return result;
  }

  /**
   * Check the social tags of one page, then fetch the image it names.
   *
   * @param {string} pageUrl
   * @param {string} html
   */
  async function checkSocialImage(pageUrl, html) {
    const tags = parseSocialTags(html);
    failures.push(...describeSocialTagFailures(pageUrl, tags));
    const [ogImage] = tags.ogImages;
    if (tags.ogImages.length !== 1 || !ogImage) {
      return;
    }
    // The tag holds the origin of the site metadata, which differs from the address under test.
    const imageUrl = rewriteOrigin(new URL(ogImage, pageUrl).href, base);
    if (seenImages.has(imageUrl)) {
      return;
    }
    seenImages.add(imageUrl);
    await visit({
      contentType: SOCIAL_IMAGE.contentType,
      isSocialImage: true,
      label: `og:image of ${pageUrl}`,
      url: imageUrl,
    });
  }

  return { checked: () => checked, failures, visit };
}

/**
 * Check every public URL of the site at `base`. `log` receives progress lines.
 *
 * @param {{ base: string, concurrency?: number, timeoutMs?: number, limit?: number, log?: (line: string) => void }} options
 * @returns {Promise<{ checked: number, failures: string[] }>}
 */
async function runSmoke({
  base,
  concurrency = DEFAULT_CONCURRENCY,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  limit,
  log,
}) {
  const { checked, failures, visit } = createVisitor({ base, timeoutMs });

  const at = (/** @type {string} */ path) => new URL(path, base).href;

  await visit({ contentType: "text/plain", label: "robots", url: at("/robots.txt") });
  const sitemap = await visit({
    contentType: "application/xml",
    label: "sitemap",
    url: at("/sitemap.xml"),
    wantBody: true,
  });
  const llms = await visit({
    contentType: "text/plain",
    label: "llms index",
    url: at("/llms.txt"),
    wantBody: true,
  });

  const allUrls = [
    ...new Set(parseSitemapLocs(sitemap.body).map((url) => rewriteOrigin(url, base))),
  ];
  if (sitemap.status === 200 && allUrls.length === 0) {
    failures.push(`${at("/sitemap.xml")} (sitemap): HTTP 200 but no <loc> entry.`);
  }
  const urls = limit === undefined ? allUrls : sampleEvenly(allUrls, limit);
  const llmsDocs = parseLlmsDocsLinks(llms.body, base);

  /** @type {Target[]} */
  const targets = urls.map((url) => ({
    checkSocialImage: true,
    contentType: "text/html",
    label: "sitemap page",
    url,
  }));
  for (const url of urls) {
    const markdown = llmsDocs.has(url.replace(TRAILING_SLASH_RE, "")) ? markdownUrlFor(url) : null;
    if (markdown) {
      targets.push({ contentType: "text/markdown", label: "docs markdown", url: markdown });
    }
  }
  for (const { contentType, path } of EXTRA_PATHS) {
    targets.push({ contentType, label: "extra path", url: at(path) });
  }

  log?.(`smoke-website: ${urls.length} sitemap URLs, ${targets.length} requests`);
  let done = 0;
  await runPool(targets, concurrency, async (target) => {
    await visit(target);
    done += 1;
    if (done % PROGRESS_EVERY === 0) {
      log?.(`smoke-website: ${done}/${targets.length}`);
    }
  });

  return { checked: checked(), failures };
}

/**
 * @param {string[]} argv
 * @returns {{ base: string, concurrency: number, timeoutMs: number, limit: number | undefined }}
 */
function parseCliArgs(argv) {
  // `pnpm run smoke:website -- --base <url>` passes the `--` separator on to the script.
  const { values } = parseArgs({
    args: argv.filter((arg) => arg !== "--"),
    options: {
      base: { type: "string" },
      concurrency: { default: String(DEFAULT_CONCURRENCY), type: "string" },
      limit: { type: "string" },
      "timeout-ms": { default: String(DEFAULT_TIMEOUT_MS), type: "string" },
    },
  });
  if (!values.base) {
    throw new Error(
      "Missing --base. Pass the origin to test, for example --base https://beta.usebondery.com",
    );
  }
  const base = new URL(values.base);
  if (base.protocol !== "http:" && base.protocol !== "https:") {
    throw new Error(`--base must start with http:// or https://, got ${values.base}`);
  }
  /** @param {string} name @param {string | undefined} raw */
  const positiveInteger = (name, raw) => {
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1) {
      throw new Error(`--${name} must be a positive integer, got ${raw}`);
    }
    return value;
  };
  return {
    base: base.origin,
    concurrency: positiveInteger("concurrency", values.concurrency),
    limit: values.limit === undefined ? undefined : positiveInteger("limit", values.limit),
    timeoutMs: positiveInteger("timeout-ms", values["timeout-ms"]),
  };
}

async function main() {
  let options;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = USAGE_EXIT_CODE;
    return;
  }

  const started = Date.now();
  const { checked, failures } = await runSmoke({ ...options, log: console.log });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const summary = `${options.base}: ${checked} requests, ${failures.length} failed, ${seconds}s`;

  const check = createCheck("smoke-website");
  for (const failure of failures) {
    // Each message already names the URL and what was wrong.
    check.add(failure); // diagnostic-message: remedy-in-value describeFailure()
  }
  if (failures.length > 0) {
    console.error(`smoke-website: ${summary}`);
  }
  // `failIfNeeded` prints every failure and sets exit code 1, then throws. The throw adds only a
  // stack trace, so the report ends here.
  try {
    check.ok(summary);
  } catch {
    // Reported above.
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

export {
  findScriptsWithoutNonce,
  markdownUrlFor,
  parseCliArgs,
  parseLlmsDocsLinks,
  parseSitemapLocs,
  rewriteOrigin,
  runSmoke,
  sampleEvenly,
};

import assert from "node:assert/strict";
import { createServer } from "node:http";
import { describe, it } from "node:test";
import {
  close,
  htmlWithSocialTags,
  listen,
  runScript,
  SITEMAP_ORIGIN,
  smoke,
  startSite,
} from "./smoke-website.fixture.mjs";
import {
  findScriptsWithoutNonce,
  markdownUrlFor,
  parseCliArgs,
  parseLlmsDocsLinks,
  parseSitemapLocs,
  rewriteOrigin,
  sampleEvenly,
} from "./smoke-website.mjs";

const MISSING_BASE_RE = /Missing --base/u;
const BAD_LIMIT_RE = /--limit must be a positive integer/u;
const ZERO_FAILED_RE = /0 failed/u;
const THREE_FAILED_RE = /3 failed/u;
const BOOM_FAILURE_RE =
  /\/boom \(sitemap page\): HTTP 500\. Body: <pre>TypeError: Unknown docs icon "Nope"<\/pre>/u;
const MISSING_FAILURE_RE = /\/missing \(sitemap page\): HTTP 404/u;
const OG_FAILURE_RE = /\/opengraph-image \(extra path\): HTTP 404/u;
const MOVED_FAILURE_RE = /\/moved \(sitemap page\): HTTP 308, redirect to \/elsewhere/u;
const ONE_FAILED_RE = /1 failed/u;
const NO_NONCE_FAILURE_RE =
  /\/flash \(sitemap page\): inline script has no nonce attribute, so the browser blocks it: <script data-mantine-script="true">try \{ var scheme = localStorage/u;
const WRONG_NONCE_FAILURE_RE =
  /\/stale \(sitemap page\): inline script has a nonce that the Content-Security-Policy header does not list, so the browser blocks it: <script nonce="other-nonce">/u;

const NONCE = "abc123+/=";
const CSP_WITH_NONCE = `default-src 'self'; script-src 'self' 'nonce-${NONCE}' 'strict-dynamic'; object-src 'none'`;
const CSP_WITHOUT_NONCE = "default-src 'self'; script-src 'self'";
const INLINE_SCRIPT = 'try { var scheme = localStorage.getItem("scheme"); } catch {}';
const SNIPPET_LENGTH = 80;
describe("parseSitemapLocs", () => {
  it("reads every <loc> and decodes XML entities", () => {
    const xml = `<?xml version="1.0"?><urlset>
      <url><loc>https://a.test/</loc><xhtml:link rel="alternate" href="https://a.test/cs"/></url>
      <url><loc>
        https://a.test/search?q=1&amp;page=2
      </loc></url>
    </urlset>`;
    assert.deepEqual(parseSitemapLocs(xml), [
      "https://a.test/",
      "https://a.test/search?q=1&page=2",
    ]);
  });

  it("returns nothing for a document with no <loc>", () => {
    assert.deepEqual(parseSitemapLocs("<html>Not found</html>"), []);
  });
});

describe("rewriteOrigin", () => {
  it("keeps path and query and swaps the origin", () => {
    assert.equal(
      rewriteOrigin("https://www.example-smoke.test/docs/a?x=1", "http://localhost:3000"),
      "http://localhost:3000/docs/a?x=1",
    );
  });

  it("drops the port and scheme of the source", () => {
    assert.equal(rewriteOrigin("http://old.test:81/", "https://beta.test"), "https://beta.test/");
  });
});

describe("markdownUrlFor", () => {
  it("maps the docs root and docs pages, and skips other paths", () => {
    assert.equal(markdownUrlFor("https://a.test/docs"), "https://a.test/docs.md");
    assert.equal(markdownUrlFor("https://a.test/docs/"), "https://a.test/docs.md");
    assert.equal(markdownUrlFor("https://a.test/docs/apps/mcp"), "https://a.test/docs/apps/mcp.md");
    assert.equal(markdownUrlFor("https://a.test/blog/x"), null);
    assert.equal(markdownUrlFor("https://a.test/docsify"), null);
  });
});

describe("parseLlmsDocsLinks", () => {
  it("keeps only docs links and moves them onto the base origin", () => {
    const text = [
      "- [Welcome](https://www.example-smoke.test/docs): Intro.",
      "- Apps: a folder with no link.",
      "  - [MCP](https://www.example-smoke.test/docs/apps/mcp): Setup.",
      "- [Blog](https://www.example-smoke.test/blog): Not docs.",
    ].join("\n");
    assert.deepEqual(
      [...parseLlmsDocsLinks(text, "http://localhost:3000")],
      ["http://localhost:3000/docs", "http://localhost:3000/docs/apps/mcp"],
    );
  });
});

describe("sampleEvenly", () => {
  it("returns every item when the count covers the list", () => {
    assert.deepEqual(sampleEvenly([1, 2, 3], 5), [1, 2, 3]);
  });

  it("spreads the sample over the whole list", () => {
    const items = Array.from({ length: 100 }, (_, index) => index);
    const sample = sampleEvenly(items, 4);
    assert.deepEqual(sample, [0, 25, 50, 75]);
  });
});

describe("findScriptsWithoutNonce", () => {
  const page = (/** @type {string} */ scripts) =>
    `<html><head>${scripts}</head><body></body></html>`;

  it("passes a script that carries the nonce of the policy", () => {
    const html = page(`<script nonce="${NONCE}">${INLINE_SCRIPT}</script>`);
    assert.deepEqual(findScriptsWithoutNonce(html, CSP_WITH_NONCE), []);
  });

  it("skips the check when the policy has no nonce", () => {
    const html = page(`<script>${INLINE_SCRIPT}</script>`);
    assert.deepEqual(findScriptsWithoutNonce(html, CSP_WITHOUT_NONCE), []);
    assert.deepEqual(findScriptsWithoutNonce(html, ""), []);
  });

  it("ignores a nonce in a directive other than script-src", () => {
    const html = page(`<script>${INLINE_SCRIPT}</script>`);
    assert.deepEqual(findScriptsWithoutNonce(html, `style-src 'nonce-${NONCE}'`), []);
  });

  it("reports a script with no nonce and a script with the wrong nonce", () => {
    const html = page(
      `<script data-mantine-script="true">${INLINE_SCRIPT}</script><script nonce="other">1</script>`,
    );
    assert.deepEqual(
      findScriptsWithoutNonce(html, CSP_WITH_NONCE).map(({ hasNonce }) => hasNonce),
      [false, true],
    );
  });

  it("cuts the snippet at 80 characters and collapses whitespace", () => {
    const html = page(`<script>\n  ${"x".repeat(200)}\n</script>`);
    const [offender] = findScriptsWithoutNonce(html, CSP_WITH_NONCE);
    assert.equal(offender?.excerpt.length, SNIPPET_LENGTH);
    assert.equal(offender?.excerpt.startsWith("<script> xxx"), true);
  });

  it("checks module and text/javascript scripts, and skips data and external scripts", () => {
    const html = page(
      [
        '<script type="module">import "/a.js"</script>',
        '<script type="text/javascript">1</script>',
        '<script type="application/ld+json">{"@context":"https://schema.org"}</script>',
        '<script type="speculationrules">{}</script>',
        '<script src="/a.js"></script>',
        '<script src="/a.js" async></script>',
      ].join(""),
    );
    assert.deepEqual(
      // Local fixture HTML, not a page body. Semgrep treats `html` plus `<script>` as XSS.
      // nosemgrep: javascript.lang.security.audit.unknown-value-with-script-tag.unknown-value-with-script-tag
      findScriptsWithoutNonce(html, CSP_WITH_NONCE).map(({ excerpt }) => excerpt.slice(0, 24)),
      ['<script type="module">im', '<script type="text/javas'],
    );
  });

  it("reads an attribute value that holds a > character", () => {
    const html = page(`<script data-x="a>b" nonce='${NONCE}'>${INLINE_SCRIPT}</script>`);
    assert.deepEqual(findScriptsWithoutNonce(html, CSP_WITH_NONCE), []);
  });

  it("reads a script whose end tag has trailing whitespace and junk", () => {
    const html = page(`<script>${INLINE_SCRIPT}</script\t\n bar>`);
    assert.equal(findScriptsWithoutNonce(html, CSP_WITH_NONCE).length, 1);
  });
});

describe("parseCliArgs", () => {
  it("requires --base and applies defaults", () => {
    assert.throws(() => parseCliArgs([]), MISSING_BASE_RE);
    assert.deepEqual(parseCliArgs(["--base", "https://beta.test/some/path"]), {
      base: "https://beta.test",
      concurrency: 8,
      limit: undefined,
      timeoutMs: 60_000,
    });
  });

  it("rejects a bad number", () => {
    assert.throws(() => parseCliArgs(["--base", "http://x.test", "--limit", "0"]), BAD_LIMIT_RE);
  });
});

describe("smoke-website end to end", () => {
  it("passes against a healthy site and skips the .md route of a folder page", async () => {
    const site = await startSite();
    try {
      const { code, output } = await smoke(site.url);
      assert.equal(code, 0, output);
      assert.match(output, ZERO_FAILED_RE);
      assert.equal(site.hits.get("/docs/a.md"), 1);
      assert.equal(site.hits.get("/docs.md"), 1);
      assert.equal(site.hits.get("/docs/folder.md"), undefined);
    } finally {
      await site.close();
    }
  });

  it("lists every failure, retries a 500 once and never retries a 404", async () => {
    const site = await startSite({
      "/boom": {
        body: '<pre>TypeError: Unknown docs icon   "Nope"</pre>',
        status: 500,
        type: "text/html",
      },
      "/missing": { body: "<html>Not found</html>", status: 404, type: "text/html" },
      "/opengraph-image": { body: "<html>Not found</html>", status: 404, type: "text/html" },
    });
    try {
      const { code, output } = await smoke(site.url);
      assert.equal(code, 1, output);
      assert.match(output, BOOM_FAILURE_RE);
      assert.match(output, MISSING_FAILURE_RE);
      assert.match(output, OG_FAILURE_RE);
      assert.match(output, THREE_FAILED_RE);
      assert.equal(site.hits.get("/boom"), 2);
      assert.equal(site.hits.get("/missing"), 1);
      assert.equal(site.hits.get("/docs/a"), 1);
    } finally {
      await site.close();
    }
  });
});

describe("smoke-website CSP nonce check", () => {
  it("passes an HTML page whose inline script carries the nonce of the header", async () => {
    const site = await startSite({
      "/ok": {
        body: htmlWithSocialTags(`<script nonce="${NONCE}">${INLINE_SCRIPT}</script>`),
        headers: { "Content-Security-Policy": CSP_WITH_NONCE },
        status: 200,
        type: "text/html; charset=utf-8",
      },
    });
    try {
      const { code, output } = await smoke(site.url);
      assert.equal(code, 0, output);
      assert.match(output, ZERO_FAILED_RE);
    } finally {
      await site.close();
    }
  });

  it("fails an HTML page whose inline script has no nonce and names the URL", async () => {
    const site = await startSite({
      "/flash": {
        body: htmlWithSocialTags(`<script data-mantine-script="true">${INLINE_SCRIPT}</script>`),
        headers: { "Content-Security-Policy": CSP_WITH_NONCE },
        status: 200,
        type: "text/html; charset=utf-8",
      },
    });
    try {
      const { code, output } = await smoke(site.url);
      assert.equal(code, 1, output);
      assert.match(output, NO_NONCE_FAILURE_RE);
      assert.match(output, ONE_FAILED_RE);
    } finally {
      await site.close();
    }
  });

  it("passes a JSON-LD script without a nonce", async () => {
    const site = await startSite({
      "/seo": {
        body: htmlWithSocialTags(
          '<script type="application/ld+json">{"@type":"Organization"}</script>',
        ),
        headers: { "Content-Security-Policy": CSP_WITH_NONCE },
        status: 200,
        type: "text/html",
      },
    });
    try {
      const { code, output } = await smoke(site.url);
      assert.equal(code, 0, output);
      assert.match(output, ZERO_FAILED_RE);
    } finally {
      await site.close();
    }
  });

  it("fails an HTML page whose inline script has a nonce the header does not list", async () => {
    const site = await startSite({
      "/stale": {
        body: htmlWithSocialTags(`<script nonce="other-nonce">${INLINE_SCRIPT}</script>`),
        headers: { "Content-Security-Policy": CSP_WITH_NONCE },
        status: 200,
        type: "text/html",
      },
    });
    try {
      const { code, output } = await smoke(site.url);
      assert.equal(code, 1, output);
      assert.match(output, WRONG_NONCE_FAILURE_RE);
    } finally {
      await site.close();
    }
  });

  it("skips the nonce check when the header has no nonce", async () => {
    const site = await startSite({
      "/plain": {
        body: htmlWithSocialTags(`<script>${INLINE_SCRIPT}</script>`),
        headers: { "Content-Security-Policy": CSP_WITHOUT_NONCE },
        status: 200,
        type: "text/html",
      },
    });
    try {
      const { code, output } = await smoke(site.url);
      assert.equal(code, 0, output);
    } finally {
      await site.close();
    }
  });
});

describe("smoke-website redirects and usage", () => {
  it("reports a redirect in the sitemap as a finding", async () => {
    const redirecting = createServer((request, response) => {
      if (request.url === "/sitemap.xml") {
        response.writeHead(200, { "Content-Type": "application/xml" });
        response.end(`<urlset><url><loc>${SITEMAP_ORIGIN}/moved</loc></url></urlset>`);
      } else if (request.url === "/moved") {
        response.writeHead(308, { Location: "/elsewhere" });
        response.end();
      } else {
        response.writeHead(200, { "Content-Type": "text/plain" });
        response.end("ok");
      }
    });
    const port = await listen(redirecting);
    try {
      const { code, output } = await smoke(`http://127.0.0.1:${port}`);
      assert.equal(code, 1, output);
      assert.match(output, MOVED_FAILURE_RE);
    } finally {
      await close(redirecting);
    }
  });

  it("exits 2 with a usage message when --base is missing", async () => {
    const { code, output } = await runScript([]);
    assert.equal(code, 2);
    assert.match(output, MISSING_BASE_RE);
  });
});

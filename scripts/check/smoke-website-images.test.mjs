import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  htmlWithSocialTags,
  OG_HEIGHT,
  OG_WIDTH,
  PREVIEW_PATH,
  SITEMAP_ORIGIN,
  smoke,
  startSite,
  webp,
} from "./smoke-website.fixture.mjs";

const NO_OG_IMAGE_RE =
  /\/no-image \(social tags\): expected exactly one og:image, found 0\. A page openGraph object replaces/u;
const TWO_OG_IMAGES_RE = /\/two-images \(social tags\): expected exactly one og:image, found 2:/u;
const SMALL_CARD_RE =
  /\/small-card \(social tags\): twitter:card is "summary", expected exactly one "summary_large_image"/u;
const MISSING_CARD_RE = /\/no-card \(social tags\): twitter:card is missing/u;
const OTHER_TWITTER_IMAGE_RE =
  /\/other-twitter \(social tags\): twitter:image .*other\.webp differs from og:image/u;
const REDIRECTED_IMAGE_RE =
  /\/moved-preview\.webp \(og:image of .*\/redirect-image\): HTTP 307, redirect to \/elsewhere\.webp/u;
const PNG_IMAGE_RE =
  /\/png\.webp \(og:image of .*\/png-image\): Content-Type "image\/png", expected "image\/webp\.\.\."/u;
const WRONG_SIZE_RE =
  /\/wide\.webp \(og:image of .*\/wide-image\): image is 1200x600, expected 1200x630/u;
const NOT_WEBP_RE =
  /\/fake\.webp \(og:image of .*\/fake-image\): the body is not a WebP file \(4 bytes\)/u;
const MISSING_IMAGE_RE = /\/gone\.webp \(og:image of .*\/gone-image\): HTTP 404, expected 200/u;

/**
 * Run the script against a site where one extra page misbehaves. Resolves with the result.
 *
 * @param {Record<string, { status: number, type: string, body: string | Buffer, headers?: Record<string, string> }>} overrides
 */
async function smokeWith(overrides) {
  const site = await startSite(overrides);
  try {
    return { ...(await smoke(site.url)), hits: site.hits };
  } finally {
    await site.close();
  }
}

const html = { status: 200, type: "text/html" };
const image = (/** @type {string} */ path) => `${SITEMAP_ORIGIN}${path}`;

describe("smoke-website social tags", () => {
  it("fetches each image once, on the origin under test, even when pages share it", async () => {
    const { code, output, hits } = await smokeWith({});
    assert.equal(code, 0, output);
    assert.equal(hits.get(PREVIEW_PATH), 1);
  });

  it("fails a page with no og:image, the case of the home page before it had a preview", async () => {
    const { code, output } = await smokeWith({
      "/no-image": { ...html, body: "<html><head></head></html>" },
    });
    assert.equal(code, 1, output);
    assert.match(output, NO_OG_IMAGE_RE);
  });

  it("fails a page with two og:image tags and does not fetch either", async () => {
    const { code, output } = await smokeWith({
      "/two-images": {
        ...html,
        body: `<html><head><meta property="og:image" content="${image("/a.webp")}"/><meta property="og:image" content="${image("/b.webp")}"/><meta name="twitter:card" content="summary_large_image"/></head></html>`,
      },
    });
    assert.equal(code, 1, output);
    assert.match(output, TWO_OG_IMAGES_RE);
  });

  it("fails a page whose twitter:card is the small card, and one with no card", async () => {
    const { code, output } = await smokeWith({
      "/no-card": {
        ...html,
        body: `<html><head><meta property="og:image" content="${image(PREVIEW_PATH)}"/></head></html>`,
      },
      "/small-card": {
        ...html,
        body: `<html><head><meta property="og:image" content="${image(PREVIEW_PATH)}"/><meta name="twitter:card" content="summary"/></head></html>`,
      },
    });
    assert.equal(code, 1, output);
    assert.match(output, SMALL_CARD_RE);
    assert.match(output, MISSING_CARD_RE);
  });

  it("fails a page whose twitter:image differs from its og:image", async () => {
    const { code, output } = await smokeWith({
      "/other-twitter": {
        ...html,
        body: htmlWithSocialTags(`<meta name="twitter:image" content="${image("/other.webp")}"/>`),
      },
    });
    assert.equal(code, 1, output);
    assert.match(output, OTHER_TWITTER_IMAGE_RE);
  });
});

describe("smoke-website social images", () => {
  it("fails an image that redirects: a crawler does not follow it", async () => {
    const { code, output } = await smokeWith({
      "/moved-preview.webp": {
        body: "",
        headers: { Location: "/elsewhere.webp" },
        status: 307,
        type: "text/plain",
      },
      "/redirect-image": {
        ...html,
        body: htmlWithSocialTags("", image("/moved-preview.webp")),
      },
    });
    assert.equal(code, 1, output);
    assert.match(output, REDIRECTED_IMAGE_RE);
  });

  it("fails an image that is a missing URL", async () => {
    const { code, output } = await smokeWith({
      "/gone-image": { ...html, body: htmlWithSocialTags("", image("/gone.webp")) },
    });
    assert.equal(code, 1, output);
    assert.match(output, MISSING_IMAGE_RE);
  });

  it("fails an image served as PNG", async () => {
    const { code, output } = await smokeWith({
      "/png-image": { ...html, body: htmlWithSocialTags("", image("/png.webp")) },
      "/png.webp": { body: webp(OG_WIDTH, OG_HEIGHT), status: 200, type: "image/png" },
    });
    assert.equal(code, 1, output);
    assert.match(output, PNG_IMAGE_RE);
  });

  it("fails a WebP with the wrong canvas size", async () => {
    const { code, output } = await smokeWith({
      "/wide-image": { ...html, body: htmlWithSocialTags("", image("/wide.webp")) },
      "/wide.webp": { body: webp(OG_WIDTH, OG_HEIGHT - 30), status: 200, type: "image/webp" },
    });
    assert.equal(code, 1, output);
    assert.match(output, WRONG_SIZE_RE);
  });

  it("fails a body that is not a WebP file although the type says so", async () => {
    const { code, output } = await smokeWith({
      "/fake-image": { ...html, body: htmlWithSocialTags("", image("/fake.webp")) },
      "/fake.webp": { body: "oops", status: 200, type: "image/webp" },
    });
    assert.equal(code, 1, output);
    assert.match(output, NOT_WEBP_RE);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { describeSocialTagFailures, parseSocialTags } from "./social-image.mjs";

describe("parseSocialTags", () => {
  it("reads og:image from property and twitter tags from name, and decodes entities", () => {
    const html = `<head>
      <meta property="og:image" content="https://a.test/x?a=1&amp;b=2"/>
      <meta name="twitter:card" content="summary_large_image"/>
      <meta name="twitter:image" content="https://a.test/y"/>
      <meta property="og:image:width" content="1200"/>
      <meta property="og:title" content="Not an image"/>
    </head>`;
    assert.deepEqual(parseSocialTags(html), {
      ogImages: ["https://a.test/x?a=1&b=2"],
      twitterCards: ["summary_large_image"],
      twitterImages: ["https://a.test/y"],
    });
  });

  it("collects every repeated tag, so a duplicate is visible", () => {
    const html = '<meta property="og:image" content="/a"/><meta property="og:image" content="/b"/>';
    assert.deepEqual(parseSocialTags(html).ogImages, ["/a", "/b"]);
  });

  it("finds nothing in a page with no social tags", () => {
    assert.deepEqual(parseSocialTags("<html><head><title>x</title></head></html>"), {
      ogImages: [],
      twitterCards: [],
      twitterImages: [],
    });
  });
});

describe("describeSocialTagFailures", () => {
  const right = {
    ogImages: ["https://a.test/i.webp"],
    twitterCards: ["summary_large_image"],
    twitterImages: ["https://a.test/i.webp"],
  };

  it("passes one og:image, the large card, and a matching or absent twitter:image", () => {
    assert.deepEqual(describeSocialTagFailures("https://a.test/", right), []);
    assert.deepEqual(
      describeSocialTagFailures("https://a.test/", { ...right, twitterImages: [] }),
      [],
    );
  });

  it("fails zero and several og:image tags", () => {
    assert.equal(
      describeSocialTagFailures("https://a.test/", { ...right, ogImages: [] }).length,
      1,
    );
    assert.equal(
      describeSocialTagFailures("https://a.test/", {
        ...right,
        ogImages: ["/a", "/b"],
        twitterImages: [],
      }).length,
      1,
    );
  });

  it("fails a card other than summary_large_image and a missing card", () => {
    assert.equal(
      describeSocialTagFailures("https://a.test/", { ...right, twitterCards: ["summary"] }).length,
      1,
    );
    assert.equal(
      describeSocialTagFailures("https://a.test/", { ...right, twitterCards: [] }).length,
      1,
    );
  });
});

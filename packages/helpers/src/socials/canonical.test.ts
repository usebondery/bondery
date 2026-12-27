import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalSocialHandle } from "#socials/canonical.js";
import { CANONICAL_SOCIAL_FIXTURES } from "#socials/canonical-fixtures.js";
import { createSocialUrl, processContactSocialFieldValue } from "#socials/socials-helpers.js";

const LINKEDIN_IN_PATH_RE = /\/in\//u;
const DIGITS_RE = /^\d+$/u;

describe("canonicalSocialHandle", () => {
  for (const fixture of CANONICAL_SOCIAL_FIXTURES) {
    it(`${fixture.platform}: ${JSON.stringify(fixture.input)}`, () => {
      assert.equal(canonicalSocialHandle(fixture.platform, fixture.input), fixture.expected);
    });
  }
});

describe("canonicalSocialHandle on a long run of slashes", () => {
  const slashes = "/".repeat(50_000);

  it("answers in linear time", () => {
    const start = performance.now();
    assert.equal(canonicalSocialHandle("facebook", `https://facebook.com/${slashes}jane`), "jane");
    assert.ok(performance.now() - start < 1000, "the input length must not multiply the time");
  });

  it("removes every trailing slash", () => {
    assert.equal(canonicalSocialHandle("facebook", `https://facebook.com/jane${slashes}`), "jane");
  });
});

describe("createSocialUrl from canonical values", () => {
  for (const fixture of CANONICAL_SOCIAL_FIXTURES) {
    if (fixture.expected === null) {
      continue;
    }
    if (
      fixture.platform !== "linkedin" &&
      fixture.platform !== "instagram" &&
      fixture.platform !== "facebook" &&
      fixture.platform !== "whatsapp" &&
      fixture.platform !== "signal" &&
      fixture.platform !== "website"
    ) {
      continue;
    }

    it(`${fixture.platform} ${fixture.expected}`, () => {
      const expected = fixture.expected ?? "";
      const url = createSocialUrl(fixture.platform, expected);
      assert.ok(url.length > 0, "canonical value must produce a URL");
      const parsed = new URL(url);
      assert.ok(parsed.protocol === "http:" || parsed.protocol === "https:");
      assert.equal(
        fixture.platform !== "linkedin" || LINKEDIN_IN_PATH_RE.test(parsed.pathname),
        true,
      );
      assert.equal(
        fixture.platform !== "facebook" ||
          !DIGITS_RE.test(expected) ||
          parsed.searchParams.get("id") === expected,
        true,
      );
    });
  }
});

describe("processContactSocialFieldValue", () => {
  it("stores the canonical LinkedIn slug", () => {
    assert.deepEqual(
      processContactSocialFieldValue("linkedin", "https://www.linkedin.com/in/Jane-Doe/"),
      { value: "jane-doe" },
    );
  });

  it("stores Facebook profile.php as the numeric id", () => {
    assert.deepEqual(
      processContactSocialFieldValue(
        "facebook",
        "https://www.facebook.com/profile.php?id=123456789",
      ),
      { value: "123456789" },
    );
  });
});

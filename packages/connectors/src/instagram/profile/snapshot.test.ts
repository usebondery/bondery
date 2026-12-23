import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseHTML } from "linkedom";
import { meta, page, snapshotCases } from "#instagram/profile/__fixtures__/snapshotCases.js";
import { readInstagramProfile } from "#instagram/profile/snapshot.js";

const baseline = JSON.parse(
  readFileSync(new URL("./__fixtures__/snapshot.baseline.json", import.meta.url), "utf8"),
) as Record<string, Record<string, unknown>>;

const read = (html: string, username: string, networkMeta: ReturnType<typeof meta> | null) =>
  readInstagramProfile(parseHTML(html).document as unknown as Document, username, networkMeta);

describe("readInstagramProfile against the recorded getInstagramSnapshot output", () => {
  for (const testCase of snapshotCases) {
    it(`returns the recorded snapshot for ${testCase.name}`, () => {
      // The old snapshot ignored the page bio. The button read it as a fallback after the
      // snapshot, so the unified reader returns it as notes. That is the only difference.
      const expected = {
        ...baseline[testCase.name],
        ...(testCase.domBio === undefined ? {} : { notes: testCase.domBio }),
      };
      // JSON drops `undefined` fields, as the recorded baseline did.
      const actual = JSON.parse(
        JSON.stringify(read(testCase.html, testCase.username, testCase.meta)),
      );
      assert.deepEqual(actual, expected);
    });
  }
});

describe("readInstagramProfile precedence", () => {
  it("takes the bio from the meta before the page", () => {
    const result = read(
      page({ bio: "page bio", user: "mira.example" }),
      "mira.example",
      meta({ description: "meta bio" }),
    );
    assert.equal(result.notes, "meta bio");
  });

  it("falls back to the page bio when the meta description is empty", () => {
    const result = read(
      page({ bio: "page bio", user: "mira.example" }),
      "mira.example",
      meta({ description: "" }),
    );
    assert.equal(result.notes, "page bio");
  });

  it("reads the page bio from the first selector with text, in order", () => {
    const html = `<html><body><header><div dir="auto"><span>   </span></div>
      <section><div dir="auto"><span> section bio </span></div></section></header></body></html>`;
    assert.equal(read(html, "mira.example", null).notes, "section bio");
  });

  it("ignores meta for a different username, including its address and category", () => {
    const result = read(
      page({ name: "Mira Page", user: "mira.example" }),
      "mira.example",
      meta({ category: "Bakery", cityName: "Elsewhere", username: "other.example" }),
    );
    assert.equal(result.displayName, "Mira Page");
    assert.equal(result.headline, undefined);
    assert.equal(result.location, undefined);
  });

  it("falls back to the username when nothing names the profile", () => {
    const result = read(page({ user: "mira.example" }), "mira.example", null);
    assert.equal(result.displayName, "mira.example");
    assert.equal(result.handle, "mira.example");
    assert.equal(result.platform, "instagram");
  });

  it("finds the photo only for the profile's own username", () => {
    const html = page({ photo: "https://img.example/other.jpg", user: "other.example" });
    assert.equal(read(html, "mira.example", null).profileImageUrl, undefined);
  });
});

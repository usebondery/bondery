import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyWebPage, type WebPageFields } from "#socials/apply-web-page.js";

function emptyFields(): WebPageFields {
  return { facebook: null, instagram: null, linkedin: null, website: null };
}

describe("applyWebPage", () => {
  it("files a LinkedIn, Instagram or Facebook URL under that handle", () => {
    const fields = emptyFields();
    applyWebPage(fields, "https://www.linkedin.com/in/ada-lovelace/");
    applyWebPage(fields, "https://instagram.com/ada.lovelace");
    applyWebPage(fields, "https://www.facebook.com/ada.lovelace");

    assert.deepEqual(fields, {
      facebook: "ada.lovelace",
      instagram: "ada.lovelace",
      linkedin: "ada-lovelace",
      website: null,
    });
  });

  it("files a lookalike host as a website, not as a social handle", () => {
    for (const url of [
      "https://notlinkedin.com/in/ada",
      "https://example.net/linkedin.com/in/ada",
      "https://notinstagram.com/ada",
      "https://example.net/?next=facebook.com/ada",
    ]) {
      const fields = emptyFields();
      applyWebPage(fields, url);

      assert.deepEqual(fields, { ...emptyFields(), website: url }, url);
    }
  });

  it("stores a normal website normalized", () => {
    const fields = emptyFields();
    applyWebPage(fields, "example.com");

    assert.equal(fields.website, "https://example.com/");
  });

  it("drops a website that fails the check of a hand-typed one", () => {
    for (const junk of ["web", "web.", "a..com", "site.x"]) {
      const fields = emptyFields();
      applyWebPage(fields, junk);

      assert.equal(fields.website, null, junk);
    }
  });

  it("lets a later valid website win after a dropped one", () => {
    const fields = emptyFields();
    applyWebPage(fields, "web.");
    applyWebPage(fields, "example.com");

    assert.equal(fields.website, "https://example.com/");
  });

  it("keeps the first value of each field", () => {
    const fields = emptyFields();
    applyWebPage(fields, "first.example");
    applyWebPage(fields, "second.example");
    applyWebPage(fields, "https://instagram.com/one");
    applyWebPage(fields, "https://instagram.com/two");

    assert.equal(fields.website, "https://first.example/");
    assert.equal(fields.instagram, "one");
  });

  it("ignores an empty value", () => {
    const fields = emptyFields();
    applyWebPage(fields, "  ");

    assert.deepEqual(fields, emptyFields());
  });
});

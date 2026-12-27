import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTACT_FIELD_MAX_LENGTHS } from "@bondery/schemas";
import { resolvePrimarySocial } from "../../lib/extension/helpers.js";
import { extensionEmptyFieldPatch } from "./extension-upsert.js";

describe("extensionEmptyFieldPatch", () => {
  it("fills only empty headline, location, and notes", () => {
    assert.deepEqual(
      extensionEmptyFieldPatch(
        { headline: null, location: null, notes: null },
        { headline: "Engineer", location: "Prague", notes: "Met at dinner" },
      ),
      { headline: "Engineer", location: "Prague", notes: "Met at dinner" },
    );
  });

  it("canonicalises the LinkedIn handle used for find-or-create", () => {
    assert.deepEqual(resolvePrimarySocial({ linkedin: "Jane-Doe" }), {
      handle: "jane-doe",
      platform: "linkedin",
    });
  });

  it("does not overwrite fields that already have values", () => {
    assert.deepEqual(
      extensionEmptyFieldPatch(
        { headline: "Existing", location: "London", notes: "Keep" },
        { headline: "New", location: "Paris", notes: "Ignore" },
      ),
      {},
    );
  });

  it("cuts a scraped headline to the limit", () => {
    const max = CONTACT_FIELD_MAX_LENGTHS.headline;
    const patch = extensionEmptyFieldPatch(
      { headline: null, location: null, notes: null },
      { headline: "h".repeat(max + 1) },
    );
    assert.equal(patch.headline?.length, max);
  });
});

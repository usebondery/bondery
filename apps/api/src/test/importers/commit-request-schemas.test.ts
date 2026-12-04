/**
 * Layer 1: the two contacts-file commit bodies say what each route reads.
 *
 * Only the vCard commit reads `source`, because it picks the default group. The Thunderbird commit
 * has one group. Its body must not list `source`, so the published spec and the schema match what
 * the route does.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  thunderbirdImportCommitRequestSchema,
  vcardImportCommitRequestSchema,
} from "@bondery/schemas";

describe("contacts-file commit request schemas", () => {
  it("lets the vCard commit carry a source", () => {
    assert.ok("source" in vcardImportCommitRequestSchema.shape);
    assert.equal(
      vcardImportCommitRequestSchema.safeParse({ contacts: [], source: "outlook" }).success,
      true,
    );
  });

  it("does not list a source on the Thunderbird commit", () => {
    assert.ok("contacts" in thunderbirdImportCommitRequestSchema.shape);
    assert.equal("source" in thunderbirdImportCommitRequestSchema.shape, false);
  });

  it("drops a source that a client sends to the Thunderbird commit", () => {
    const parsed = thunderbirdImportCommitRequestSchema.parse({ contacts: [], source: "outlook" });

    assert.equal("source" in parsed, false);
  });
});

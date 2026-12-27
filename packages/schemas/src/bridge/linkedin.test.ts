import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BRIDGE_ENRICHMENTS_PER_RUN,
  bridgeEnrichmentCandidatesResponseSchema,
  bridgeRunEnrichmentFailureRequestSchema,
  LINKEDIN_CONNECTIONS_BATCH_MAX,
  LINKEDIN_HANDLE_MAX_LENGTH,
  LINKEDIN_PHOTO_URL_MAX_LENGTH,
  linkedInConnectionsBatchRequestSchema,
  linkedInEnrichmentSchema,
} from "#bridge/linkedin.js";
import { CONTACT_FIELD_MAX_LENGTHS } from "#constants/index.js";

const AT = "2026-12-14T12:00:00.000Z";

function connection(handle = "ada-lovelace") {
  return {
    connectedAt: AT,
    firstName: "Ada",
    handle,
    headline: "Mathematician",
    lastName: "Lovelace",
    photoUrl: "https://example.test/ada.jpg",
  };
}

function sections() {
  return {
    bio: "ok" as const,
    education: "empty" as const,
    identity: "ok" as const,
    location: "empty" as const,
    workHistory: "layout-drift" as const,
  };
}

describe("linkedin bridge schemas", () => {
  it("accepts a connection and a batch at the cap", () => {
    const connections = Array.from({ length: LINKEDIN_CONNECTIONS_BATCH_MAX }, (_, index) =>
      connection(`ada-${index}`),
    );
    assert.equal(
      linkedInConnectionsBatchRequestSchema.parse({ connections }).connections.length,
      100,
    );
  });

  it("rejects a batch over 100 and fields past their maximum", () => {
    const connections = Array.from({ length: LINKEDIN_CONNECTIONS_BATCH_MAX + 1 }, (_, index) =>
      connection(`ada-${index}`),
    );
    assert.equal(linkedInConnectionsBatchRequestSchema.safeParse({ connections }).success, false);
    assert.equal(
      linkedInConnectionsBatchRequestSchema.safeParse({
        connections: [connection("h".repeat(LINKEDIN_HANDLE_MAX_LENGTH + 1))],
      }).success,
      false,
    );
    assert.equal(
      linkedInConnectionsBatchRequestSchema.safeParse({
        connections: [
          { ...connection(), firstName: "a".repeat(CONTACT_FIELD_MAX_LENGTHS.firstName + 1) },
        ],
      }).success,
      false,
    );
    assert.equal(
      linkedInConnectionsBatchRequestSchema.safeParse({
        connections: [
          {
            ...connection(),
            photoUrl: `https://example.test/${"a".repeat(LINKEDIN_PHOTO_URL_MAX_LENGTH)}`,
          },
        ],
      }).success,
      false,
    );
  });

  it("accepts an enrichment that reuses the contact request plus sections", () => {
    const input = {
      completeness: 0.8,
      firstName: "Ada",
      headline: "Mathematician",
      sections: sections(),
    };
    assert.equal(linkedInEnrichmentSchema.parse(input).completeness, 0.8);
  });

  it("caps the candidate list at one run and accepts an empty list", () => {
    const handles = Array.from({ length: BRIDGE_ENRICHMENTS_PER_RUN + 1 }, (_, i) => `ada-${i}`);
    const accepts = (value: unknown) =>
      bridgeEnrichmentCandidatesResponseSchema.safeParse(value).success;

    assert.equal(accepts({ handles: [] }), true);
    assert.equal(accepts({ handles: handles.slice(1) }), true);
    assert.equal(accepts({ handles }), false);
  });

  it("accepts only a handle in an enrichment failure", () => {
    const accepts = (value: unknown) =>
      bridgeRunEnrichmentFailureRequestSchema.safeParse(value).success;

    assert.equal(accepts({ handle: "ada-lovelace" }), true);
    assert.equal(accepts({ handle: " " }), false);
    assert.equal(accepts({ handle: "ada-lovelace", message: "Ada is private" }), false);
  });

  it("rejects completeness outside 0 to 1 and a missing section", () => {
    const input = { completeness: 1.1, sections: sections() };
    assert.equal(linkedInEnrichmentSchema.safeParse(input).success, false);
    const { bio: _bio, ...rest } = sections();
    assert.equal(
      linkedInEnrichmentSchema.safeParse({ completeness: 1, sections: rest }).success,
      false,
    );
  });
});

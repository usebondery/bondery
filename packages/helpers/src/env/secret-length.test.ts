import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertSecretLength, MIN_SECRET_LENGTH } from "#env/secret-length.js";

const NAME = "BONDERY_PRIVATE_EXAMPLE_SECRET";
const TOO_SHORT_RE = /BONDERY_PRIVATE_EXAMPLE_SECRET must have at least 32 characters/u;

describe("assertSecretLength", () => {
  it("accepts a secret of exactly the minimum length", () => {
    assert.doesNotThrow(() => assertSecretLength(NAME, "a".repeat(MIN_SECRET_LENGTH)));
  });

  it("rejects a secret that is one character short", () => {
    assert.throws(() => assertSecretLength(NAME, "a".repeat(MIN_SECRET_LENGTH - 1)), TOO_SHORT_RE);
  });

  it("rejects a missing or empty secret", () => {
    assert.throws(() => assertSecretLength(NAME, undefined), TOO_SHORT_RE);
    assert.throws(() => assertSecretLength(NAME, ""), TOO_SHORT_RE);
  });

  it("does not count spaces at both ends", () => {
    const padded = ` ${"a".repeat(MIN_SECRET_LENGTH - 1)} `;
    assert.throws(() => assertSecretLength(NAME, padded), TOO_SHORT_RE);
  });

  it("keeps the secret out of the message", () => {
    assert.throws(
      () => assertSecretLength(NAME, "hunter2"),
      (error: Error) => !error.message.includes("hunter2"),
    );
  });
});

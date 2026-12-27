import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalSocialHandle } from "@bondery/helpers/socials";

describe("mobile optimistic social handles", () => {
  it("stores the same canonical LinkedIn slug the API stores", () => {
    assert.equal(
      canonicalSocialHandle("linkedin", "https://www.linkedin.com/in/Jane-Doe/"),
      "jane-doe",
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { processContactSocialFieldValue } from "@bondery/helpers";

describe("processContactSocialFieldValue", () => {
  it("canonicalises a LinkedIn URL the same way the API stores it", () => {
    assert.deepEqual(
      processContactSocialFieldValue("linkedin", "https://www.linkedin.com/in/Jane-Doe/"),
      { value: "jane-doe" },
    );
  });

  it("canonicalises a Facebook profile.php URL to the numeric id", () => {
    assert.deepEqual(
      processContactSocialFieldValue(
        "facebook",
        "https://www.facebook.com/profile.php?id=123456789",
      ),
      { value: "123456789" },
    );
  });
});

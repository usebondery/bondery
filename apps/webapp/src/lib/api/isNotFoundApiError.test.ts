import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError } from "@bondery/helpers/api";
import { isNotFoundApiError } from "./isNotFoundApiError.js";
import { missingResourceError } from "./missingResourceError.js";

describe("isNotFoundApiError", () => {
  it("is true for a missing group", () => {
    assert.equal(isNotFoundApiError(missingResourceError("group_not_found")), true);
  });

  it("is false when the server or the network fails", () => {
    const unavailable = new ApiError({
      code: "service_unavailable",
      developerMessage: "service_unavailable",
      status: 503,
    });
    assert.equal(isNotFoundApiError(unavailable), false);
    assert.equal(isNotFoundApiError(new TypeError("Failed to fetch")), false);
  });
});

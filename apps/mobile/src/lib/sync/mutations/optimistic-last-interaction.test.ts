import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lastInteractionForOptimisticCreate } from "./optimistic-last-interaction.ts";

describe("lastInteractionForOptimisticCreate", () => {
  it("stores null when the payload has no lastInteraction", () => {
    assert.equal(lastInteractionForOptimisticCreate(undefined), null);
  });

  it("stores null when the payload lastInteraction is null", () => {
    assert.equal(lastInteractionForOptimisticCreate(null), null);
  });

  it("keeps an explicit lastInteraction date", () => {
    assert.equal(
      lastInteractionForOptimisticCreate("2026-05-04T00:00:00.000Z"),
      "2026-05-04T00:00:00.000Z",
    );
  });
});

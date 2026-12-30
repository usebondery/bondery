import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getMarkerBounds } from "./markerBounds";

describe("getMarkerBounds", () => {
  it("holds two places that are far apart", () => {
    const london = { latitude: 51.5, longitude: -0.13 };
    const turin = { latitude: 45.07, longitude: 7.69 };
    assert.deepEqual(getMarkerBounds([turin, london]), [
      [-0.13, 45.07],
      [7.69, 51.5],
    ]);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getOutputSize, getRotatedSize } from "#ImageCropper/cropImage.js";

const area = (width: number, height: number) => ({ height, width, x: 0, y: 0 });

describe("crop geometry", () => {
  it("swaps the sides after a quarter turn", () => {
    const { height, width } = getRotatedSize(400, 300, 90);
    assert.equal(Math.round(width), 300);
    assert.equal(Math.round(height), 400);
  });

  it("keeps the sides after a half turn and a full turn", () => {
    for (const rotation of [0, 180, 360]) {
      const { height, width } = getRotatedSize(400, 300, rotation);
      assert.equal(Math.round(width), 400);
      assert.equal(Math.round(height), 300);
    }
  });

  it("makes a large crop smaller", () => {
    assert.deepEqual(getOutputSize(area(4000, 4000), 1000), {
      height: 1000,
      scale: 0.25,
      width: 1000,
    });
  });

  it("does not enlarge a small crop", () => {
    assert.deepEqual(getOutputSize(area(200, 200), 1000), { height: 200, scale: 1, width: 200 });
  });
});

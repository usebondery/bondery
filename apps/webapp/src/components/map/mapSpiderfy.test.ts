import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AUTO_SPIDERFY_MAX_COUNT,
  isSamePlaceCluster,
  layoutSpiderfy,
  retainSpiderfyMarkers,
  SAME_PLACE_ZOOM,
  shouldAutoSpiderfy,
  shouldSpiderfyOnClick,
} from "./mapSpiderfy.js";

const AVATAR_SIZE_PX = 34;
const TARGET_SPACING_PX = 44;
const SPACING_SLACK_PX = 1;

function pairwiseDistances(offsets: { offsetX: number; offsetY: number }[]): number[] {
  const distances: number[] = [];
  for (let i = 0; i < offsets.length; i += 1) {
    const current = offsets[i];
    if (current === undefined) {
      continue;
    }
    for (let j = i + 1; j < offsets.length; j += 1) {
      const other = offsets[j];
      if (other === undefined) {
        continue;
      }
      distances.push(Math.hypot(current.offsetX - other.offsetX, current.offsetY - other.offsetY));
    }
  }
  return distances;
}

function radii(offsets: { offsetX: number; offsetY: number }[]): number[] {
  const values: number[] = [];
  for (const offset of offsets) {
    values.push(Math.hypot(offset.offsetX, offset.offsetY));
  }
  return values;
}

describe("layoutSpiderfy", () => {
  it("returns an empty list for a non-positive count", () => {
    assert.deepEqual(layoutSpiderfy(0), []);
    assert.deepEqual(layoutSpiderfy(-3), []);
  });

  it("places eight or fewer pins on a circle with tappable spacing", () => {
    for (const count of [2, 5, 8]) {
      const offsets = layoutSpiderfy(count);
      assert.equal(offsets.length, count);

      const ring = radii(offsets);
      const [firstRadius] = ring;
      assert.ok(firstRadius !== undefined);
      for (const radius of ring) {
        assert.ok(Math.abs(radius - firstRadius) < 1e-6);
        assert.ok(radius + 1e-6 >= AVATAR_SIZE_PX / 2);
      }

      const distances = pairwiseDistances(offsets);
      const minSpacing = Math.min(...distances);
      assert.ok(
        minSpacing + SPACING_SLACK_PX >= TARGET_SPACING_PX,
        `count ${count} min spacing ${minSpacing}`,
      );
    }
  });

  it("places nine or more pins on a spiral with tappable spacing", () => {
    for (const count of [9, 12, 20]) {
      const offsets = layoutSpiderfy(count);
      assert.equal(offsets.length, count);

      const ring = radii(offsets);
      const minRadius = Math.min(...ring);
      const maxRadius = Math.max(...ring);
      assert.ok(maxRadius - minRadius > 1, `count ${count} should not stay on one ring`);

      const distances = pairwiseDistances(offsets);
      const minSpacing = Math.min(...distances);
      assert.ok(
        minSpacing + SPACING_SLACK_PX >= TARGET_SPACING_PX,
        `count ${count} min spacing ${minSpacing}`,
      );
    }
  });

  it("does not cap how many pins it lays out", () => {
    const offsets = layoutSpiderfy(100);
    assert.equal(offsets.length, 100);
  });
});

describe("isSamePlaceCluster", () => {
  it("is true when every leaf sits on the same geocode", () => {
    assert.equal(
      isSamePlaceCluster([
        { latitude: 50.0755, longitude: 14.4378 },
        { latitude: 50.0755, longitude: 14.4378 },
        { latitude: 50.0755 + 1e-6, longitude: 14.4378 },
      ]),
      true,
    );
  });

  it("is false when any leaf is a different place", () => {
    assert.equal(
      isSamePlaceCluster([
        { latitude: 50.0755, longitude: 14.4378 },
        { latitude: 50.08, longitude: 14.45 },
      ]),
      false,
    );
  });

  it("is false for an empty leaf list", () => {
    assert.equal(isSamePlaceCluster([]), false);
  });
});

describe("shouldSpiderfyOnClick", () => {
  it("spiderfies coincident leaves even when Supercluster can still zoom", () => {
    assert.equal(
      shouldSpiderfyOnClick({
        expansionZoom: 8,
        leaves: [
          { latitude: 50.0755, longitude: 14.4378 },
          { latitude: 50.0755, longitude: 14.4378 },
        ],
        maxZoom: 20,
      }),
      true,
    );
  });

  it("expands mixed nearby leaves when Supercluster can split", () => {
    assert.equal(
      shouldSpiderfyOnClick({
        expansionZoom: 14,
        leaves: [
          { latitude: 50.0755, longitude: 14.4378 },
          { latitude: 50.08, longitude: 14.45 },
        ],
        maxZoom: 20,
      }),
      false,
    );
  });

  it("spiderfies mixed leaves when Supercluster cannot split before maxZoom", () => {
    assert.equal(
      shouldSpiderfyOnClick({
        expansionZoom: 20,
        leaves: [
          { latitude: 50.0755, longitude: 14.4378 },
          { latitude: 50.075_51, longitude: 14.437_81 },
        ],
        maxZoom: 20,
      }),
      true,
    );
  });

  it("does not spiderfy a single leaf", () => {
    assert.equal(
      shouldSpiderfyOnClick({
        expansionZoom: 20,
        leaves: [{ latitude: 50.0755, longitude: 14.4378 }],
        maxZoom: 20,
      }),
      false,
    );
  });
});

describe("same-place zoom", () => {
  it("is city scale so the fan is large enough to tap", () => {
    assert.equal(SAME_PLACE_ZOOM, 13);
  });
});

describe("shouldAutoSpiderfy", () => {
  const prague = [
    { latitude: 50.0755, longitude: 14.4378 },
    { latitude: 50.0755, longitude: 14.4378 },
  ];

  it("fans a small same-place group at city zoom without a click", () => {
    assert.equal(
      shouldAutoSpiderfy({
        expansionZoom: 20,
        leaves: prague,
        maxZoom: 20,
        zoom: SAME_PLACE_ZOOM,
      }),
      true,
    );
  });

  it("keeps a world-zoom count bubble so Europe is not covered in fans", () => {
    assert.equal(
      shouldAutoSpiderfy({
        expansionZoom: 20,
        leaves: prague,
        maxZoom: 20,
        zoom: 4,
      }),
      false,
    );
  });

  it("leaves groups larger than a circle as a bubble until click", () => {
    const pin = { latitude: 50.0755, longitude: 14.4378 };
    const leaves = Array.from({ length: AUTO_SPIDERFY_MAX_COUNT + 1 }, () => pin);
    assert.equal(
      shouldAutoSpiderfy({
        expansionZoom: 20,
        leaves,
        maxZoom: 20,
        zoom: SAME_PLACE_ZOOM,
      }),
      false,
    );
  });

  it("does not auto-fan mixed nearby people that Supercluster can still split", () => {
    assert.equal(
      shouldAutoSpiderfy({
        expansionZoom: 14,
        leaves: [
          { latitude: 50.0755, longitude: 14.4378 },
          { latitude: 50.08, longitude: 14.45 },
        ],
        maxZoom: 20,
        zoom: SAME_PLACE_ZOOM,
      }),
      false,
    );
  });
});

describe("retainSpiderfyMarkers", () => {
  it("keeps the fan when the same people are still in the new pin set", () => {
    const next = retainSpiderfyMarkers(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      new Set(["a", "b", "c", "d"]),
    );
    assert.deepEqual(next, [{ id: "a" }, { id: "b" }, { id: "c" }]);
  });

  it("drops people who left the viewport and closes when fewer than two remain", () => {
    const kept = retainSpiderfyMarkers(
      [{ id: "a" }, { id: "b" }, { id: "c" }],
      new Set(["a", "c"]),
    );
    assert.deepEqual(kept, [{ id: "a" }, { id: "c" }]);
    assert.equal(retainSpiderfyMarkers([{ id: "a" }, { id: "b" }], new Set(["a"])), null);
  });
});

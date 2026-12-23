/** Pixel diameter of `PersonMapAvatarMarker`. */
const AVATAR_SIZE_PX = 34;
/** Gap between avatar rings so two pins stay tappable. */
const AVATAR_GAP_PX = 10;
/** Center-to-center target: 34px avatar plus a ~10px gap. */
const TARGET_SPACING_PX = AVATAR_SIZE_PX + AVATAR_GAP_PX;
/** Radius of `PlaceAnchorMarker` including the white ring. */
const ANCHOR_RADIUS_PX = 6;
/**
 * Keep avatar centers clear of the place anchor. Closer than this and the
 * 34px ring covers the pin they fan from.
 */
const MIN_RADIUS_PX = AVATAR_SIZE_PX / 2 + ANCHOR_RADIUS_PX + AVATAR_GAP_PX;
/** Leaflet.markercluster fans a circle up to 8, then a spiral. */
const CIRCLE_MAX_COUNT = 8;
/** Auto-fan same-place groups that still fit on one circle. */
const AUTO_SPIDERFY_MAX_COUNT = CIRCLE_MAX_COUNT;
/**
 * Degrees. Typical city geocodes collapse to the same point; 1e-5° is about
 * one metre, so Supercluster still treats them as one pixel at every zoom.
 */
const SAME_PLACE_EPSILON_DEG = 1e-5;
/** Leaflet.markercluster `_spiralLengthStart` before avatar scaling. */
const LEAFLET_SPIRAL_LENGTH_START = 11;
/** Leaflet.markercluster `_spiralLengthFactor` before avatar scaling. */
const LEAFLET_SPIRAL_LENGTH_FACTOR = 5;
/**
 * Leaflet.markercluster `_spiralLengthStart`, scaled so the first turn clears
 * a 34px avatar instead of a 12px default pin.
 */
const SPIRAL_LENGTH_START = MIN_RADIUS_PX;
/** Leaflet `_spiralFootSeparation`, scaled to the 44px spacing target. */
const SPIRAL_FOOT_SEPARATION = TARGET_SPACING_PX;
/** Leaflet `_spiralLengthFactor`, scaled with the same ratio as the start length. */
const SPIRAL_LENGTH_FACTOR =
  LEAFLET_SPIRAL_LENGTH_FACTOR * (MIN_RADIUS_PX / LEAFLET_SPIRAL_LENGTH_START);
/** Leaflet spiral angle drift; keeps later turns from stacking on earlier ones. */
const SPIRAL_ANGLE_DRIFT = 0.0005;

/**
 * City-scale zoom. A fan at world zoom is smaller than a finger. Supercluster
 * still will not split coincident geocodes past this zoom.
 */
const SAME_PLACE_ZOOM = 13;

type SpiderfyOffset = {
  offsetX: number;
  offsetY: number;
};

type SpiderfyLeaf = {
  latitude: number;
  longitude: number;
};

function distancePx(a: SpiderfyOffset, b: SpiderfyOffset): number {
  return Math.hypot(a.offsetX - b.offsetX, a.offsetY - b.offsetY);
}

function radiusPx(offset: SpiderfyOffset): number {
  return Math.hypot(offset.offsetX, offset.offsetY);
}

function measureOffsets(offsets: SpiderfyOffset[]): { minRadius: number; minSpacing: number } {
  let minSpacing = Number.POSITIVE_INFINITY;
  let minRadius = Number.POSITIVE_INFINITY;

  for (let i = 0; i < offsets.length; i += 1) {
    const current = offsets[i];
    if (current === undefined) {
      continue;
    }
    const radius = radiusPx(current);
    if (radius < minRadius) {
      minRadius = radius;
    }
    for (let j = i + 1; j < offsets.length; j += 1) {
      const other = offsets[j];
      if (other === undefined) {
        continue;
      }
      const spacing = distancePx(current, other);
      if (spacing < minSpacing) {
        minSpacing = spacing;
      }
    }
  }

  return { minRadius, minSpacing };
}

function scaleNeededForAvatars(minRadius: number, minSpacing: number): number {
  let scale = 1;
  if (minSpacing > 0 && minSpacing < TARGET_SPACING_PX) {
    scale = TARGET_SPACING_PX / minSpacing;
  }
  const scaledMinRadius = minRadius * scale;
  if (scaledMinRadius > 0 && scaledMinRadius < MIN_RADIUS_PX) {
    scale *= MIN_RADIUS_PX / scaledMinRadius;
  }
  return scale;
}

/**
 * Uniform scale keeps the Leaflet spiral shape while 34px avatars plus a gap
 * stay tappable. Leaflet's defaults were measured for 12px pins.
 */
function scaleOffsetsForAvatars(offsets: SpiderfyOffset[]): SpiderfyOffset[] {
  if (offsets.length === 0) {
    return offsets;
  }

  const { minRadius, minSpacing } = measureOffsets(offsets);
  const scale = scaleNeededForAvatars(minRadius, minSpacing);
  if (scale === 1) {
    return offsets;
  }

  const scaled: SpiderfyOffset[] = [];
  for (const offset of offsets) {
    scaled.push({
      offsetX: offset.offsetX * scale,
      offsetY: offset.offsetY * scale,
    });
  }
  return scaled;
}

function layoutCircle(count: number): SpiderfyOffset[] {
  if (count === 1) {
    return [{ offsetX: 0, offsetY: -MIN_RADIUS_PX }];
  }

  const angleStep = (Math.PI * 2) / count;
  const chordRadius = TARGET_SPACING_PX / (2 * Math.sin(Math.PI / count));
  const radius = Math.max(MIN_RADIUS_PX, chordRadius);
  const offsets: SpiderfyOffset[] = [];
  // Start at the top so the first pin is not under a tooltip that opens upward.
  const startAngle = -Math.PI / 2;

  for (let i = 0; i < count; i += 1) {
    const angle = startAngle + i * angleStep;
    offsets.push({
      offsetX: radius * Math.cos(angle),
      offsetY: radius * Math.sin(angle),
    });
  }

  return offsets;
}

/**
 * Leaflet.markercluster `_generatePointsSpiral`. The constants are scaled for
 * 34px avatars; the original values assumed a much smaller default marker.
 */
function layoutSpiral(count: number): SpiderfyOffset[] {
  const offsets: SpiderfyOffset[] = [];
  for (let i = 0; i < count; i += 1) {
    offsets.push({ offsetX: 0, offsetY: 0 });
  }

  let legLength = SPIRAL_LENGTH_START;
  let angle = 0;
  const twoPi = Math.PI * 2;

  for (let i = count - 1; i >= 0; i -= 1) {
    const slot = offsets[i];
    if (slot === undefined) {
      continue;
    }
    angle += SPIRAL_FOOT_SEPARATION / legLength + i * SPIRAL_ANGLE_DRIFT;
    slot.offsetX = legLength * Math.cos(angle);
    slot.offsetY = legLength * Math.sin(angle);
    legLength += SPIRAL_LENGTH_FACTOR / (angle + twoPi);
  }

  return scaleOffsetsForAvatars(offsets);
}

/** Pixel offsets around a coincident pin. Circle through 8; spiral from 9 up. */
function layoutSpiderfy(count: number): SpiderfyOffset[] {
  if (count <= 0) {
    return [];
  }
  if (count <= CIRCLE_MAX_COUNT) {
    return layoutCircle(count);
  }
  return layoutSpiral(count);
}

/**
 * Viewport pin queries rebuild Supercluster on every camera fetch. Keep the
 * open fan when the same people are still in the new set.
 */
function retainSpiderfyMarkers<T extends { id: string }>(
  markers: readonly T[],
  presentIds: ReadonlySet<string>,
): T[] | null {
  const next: T[] = [];
  for (const marker of markers) {
    if (presentIds.has(marker.id)) {
      next.push(marker);
    }
  }
  if (next.length < 2) {
    return null;
  }
  return next;
}

/**
 * Coincident geocodes (one city name, many people) never occupy more than one
 * Supercluster pixel, so zoom-to-expand would leave a count bubble forever.
 */
function isSamePlaceCluster(leaves: readonly SpiderfyLeaf[]): boolean {
  if (leaves.length === 0) {
    return false;
  }
  const [first] = leaves;
  if (first === undefined) {
    return false;
  }

  for (const leaf of leaves) {
    if (Math.abs(leaf.latitude - first.latitude) > SAME_PLACE_EPSILON_DEG) {
      return false;
    }
    if (Math.abs(leaf.longitude - first.longitude) > SAME_PLACE_EPSILON_DEG) {
      return false;
    }
  }

  return true;
}

/**
 * Same-place pins must fan. Mixed nearby pins still zoom. When Supercluster
 * cannot split before `maxZoom`, zoom-to-expand would also stick on a bubble.
 */
function shouldSpiderfyOnClick(input: {
  expansionZoom: number;
  leaves: readonly SpiderfyLeaf[];
  maxZoom: number;
}): boolean {
  if (input.leaves.length < 2) {
    return false;
  }
  if (isSamePlaceCluster(input.leaves)) {
    return true;
  }
  return input.expansionZoom >= input.maxZoom;
}

/**
 * Small same-place groups fan on their own at city zoom. Larger groups stay a
 * count bubble until click, so a 50-person Prague pin does not cover the map.
 */
function shouldAutoSpiderfy(input: {
  expansionZoom: number;
  leaves: readonly SpiderfyLeaf[];
  maxZoom: number;
  zoom: number;
}): boolean {
  if (input.zoom < SAME_PLACE_ZOOM) {
    return false;
  }
  if (input.leaves.length > AUTO_SPIDERFY_MAX_COUNT) {
    return false;
  }
  return shouldSpiderfyOnClick({
    expansionZoom: input.expansionZoom,
    leaves: input.leaves,
    maxZoom: input.maxZoom,
  });
}

export type { SpiderfyLeaf, SpiderfyOffset };
export {
  AUTO_SPIDERFY_MAX_COUNT,
  isSamePlaceCluster,
  layoutSpiderfy,
  retainSpiderfyMarkers,
  SAME_PLACE_ZOOM,
  shouldAutoSpiderfy,
  shouldSpiderfyOnClick,
};

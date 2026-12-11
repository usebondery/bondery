const SMALL_MARKER_MAX_PX = 24;
const MEDIUM_MARKER_MAX_PX = 36;

/** Mantine font size for the number in a marker of `size` px. */
export function markerFontSize(size: number): "xs" | "sm" | "md" {
  if (size <= SMALL_MARKER_MAX_PX) {
    return "xs";
  }
  return size <= MEDIUM_MARKER_MAX_PX ? "sm" : "md";
}

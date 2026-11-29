/**
 * Width in px of a badge drawn at `height` px, from the artwork's own viewBox. The badges of
 * different stores have slightly different proportions, so each one gets its own width and the
 * two sit at the same height in a row.
 */
export function badgeWidth(height: number, artwork: { height: number; width: number }): number {
  return Math.round((height * artwork.width) / artwork.height);
}

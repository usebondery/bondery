/**
 * Optimistic create stores the payload date, or null when none was given.
 * A missing last interaction is not the current time.
 */
export function lastInteractionForOptimisticCreate(
  lastInteraction: string | null | undefined,
): string | null {
  return lastInteraction ?? null;
}

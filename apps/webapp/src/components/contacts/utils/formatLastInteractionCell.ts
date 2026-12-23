/**
 * Table cell text for last interaction. `null` means no interaction is known.
 */
export function formatLastInteractionCell(
  lastInteraction: string | null | undefined,
  formatDate: (date: Date) => string,
  neverLabel: string,
): { dimmed: boolean; text: string } {
  if (!lastInteraction) {
    return { dimmed: true, text: neverLabel };
  }
  return { dimmed: false, text: formatDate(new Date(lastInteraction)) };
}

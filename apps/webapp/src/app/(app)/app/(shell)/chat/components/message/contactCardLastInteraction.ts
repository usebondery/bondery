/**
 * Chat cards hide last interaction when the field is absent.
 * `null` means no interaction is known. A date string is shown as a date.
 */
export function contactCardLastInteractionKind(
  lastInteraction: string | null | undefined,
): "absent" | "never" | "date" {
  if (lastInteraction === undefined) {
    return "absent";
  }
  if (lastInteraction === null) {
    return "never";
  }
  return "date";
}

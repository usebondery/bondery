/**
 * Match a single produced character (`event.key`), not a physical key.
 *
 * `?` is Shift+/ on a US layout and a different key on Czech. Modifier chords
 * (`mod+k`) do not use this helper.
 */
export function matchesProducedCharacter(
  expected: string,
  event: {
    altKey: boolean;
    ctrlKey: boolean;
    key: string;
    metaKey: boolean;
  },
): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false;
  }
  return event.key === expected;
}

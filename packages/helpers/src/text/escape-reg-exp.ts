/**
 * Escapes a value so that a `new RegExp()` pattern matches it as plain text.
 *
 * Hermes has no `RegExp.escape`, so code that the mobile app also runs uses this function.
 */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\/-]/gu, (character) =>
    character === "-" ? "\\x2d" : `\\${character}`,
  );
}

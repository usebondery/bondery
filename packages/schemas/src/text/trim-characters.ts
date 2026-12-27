/**
 * Trims by scanning from the edges, so the time grows with the length of the text. A regular
 * expression such as `/\/+$/` starts again at every slash, and its time grows with the square.
 *
 * This lives in the schemas package because it is the lowest one: the helpers package depends on it.
 */

/** Removes every leading character that is in `characters`. */
function trimStartCharacters(value: string, characters: string): string {
  let start = 0;
  while (start < value.length && characters.includes(value.charAt(start))) {
    start += 1;
  }
  return value.slice(start);
}

/** Removes every trailing character that is in `characters`. */
function trimEndCharacters(value: string, characters: string): string {
  let end = value.length;
  while (end > 0 && characters.includes(value.charAt(end - 1))) {
    end -= 1;
  }
  return value.slice(0, end);
}

/** Removes the slashes at the end of a URL or a path. */
function stripTrailingSlashes(value: string): string {
  return trimEndCharacters(value, "/");
}

export { stripTrailingSlashes, trimEndCharacters, trimStartCharacters };

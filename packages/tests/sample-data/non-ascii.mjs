/**
 * Keeps the non-ASCII letters of a source name in the synthetic name that replaces it.
 *
 * A fixture from a legacy-charset export is worthless if every byte is ASCII, because the
 * importer's charset handling is then never exercised.
 */

const NON_ASCII_LETTER = /[\u0080-￿]/u;
const ASCII_LOWERCASE_LETTER = /[a-z]/u;

/**
 * Gives a synthetic name the non-ASCII letters of the source name it replaces.
 *
 * A fixture made from a legacy-charset export is worthless if every byte is ASCII, because the
 * importer's charset handling is then never exercised. Each non-ASCII source letter lands on the
 * first matching base letter of the synthetic name, so `Elena Parker` becomes `Elená Pařker` after
 * a source with `á` and `ř`. One letter is not personal data.
 *
 * The result always holds at least one non-ASCII letter when the source did. A letter whose base
 * letter is missing from the name takes the first lowercase letter that is still ASCII. The
 * synthetic contact is picked by a seed that depends on the file paths, so without this rule a
 * fixture could lose its only non-ASCII letter on a re-run and change its charset.
 */
function carryNonAscii(synthetic, source) {
  let out = synthetic;
  const replaceAt = (at, character) => {
    // The letter takes the case of the letter it replaces, so `Rometty` becomes `Řometty`.
    const isUpper = out[at] === out[at].toUpperCase();
    const letter = isUpper ? character.toUpperCase() : character.toLowerCase();
    out = `${out.slice(0, at)}${letter}${out.slice(at + 1)}`;
  };
  const unplaced = [];
  for (const character of source) {
    if ((character.codePointAt(0) ?? 0) < 0x80) {
      continue;
    }
    const base = character.normalize("NFD")[0]?.toLowerCase() ?? "";
    const at = out.toLowerCase().indexOf(base);
    if (base !== "" && at !== -1) {
      replaceAt(at, character);
    } else {
      unplaced.push(character);
    }
  }
  const hasNonAscii = NON_ASCII_LETTER.test(out);
  const [first] = unplaced;
  if (!hasNonAscii && first !== undefined) {
    const at = [...out].findIndex((letter) => ASCII_LOWERCASE_LETTER.test(letter));
    if (at !== -1) {
      replaceAt(at, first);
    }
  }
  return out;
}

export { carryNonAscii };

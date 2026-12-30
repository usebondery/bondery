const CYRILLIC_TO_LATIN = new Map([
  ["А", "A"],
  ["Б", "B"],
  ["В", "V"],
  ["Г", "G"],
  ["Д", "D"],
  ["Ђ", "Đ"],
  ["Е", "E"],
  ["Ж", "Ž"],
  ["З", "Z"],
  ["И", "I"],
  ["Ј", "J"],
  ["К", "K"],
  ["Л", "L"],
  ["Љ", "Lj"],
  ["М", "M"],
  ["Н", "N"],
  ["Њ", "Nj"],
  ["О", "O"],
  ["П", "P"],
  ["Р", "R"],
  ["С", "S"],
  ["Т", "T"],
  ["Ћ", "Ć"],
  ["У", "U"],
  ["Ф", "F"],
  ["Х", "H"],
  ["Ц", "C"],
  ["Ч", "Č"],
  ["Џ", "Dž"],
  ["Ш", "Š"],
  ["а", "a"],
  ["б", "b"],
  ["в", "v"],
  ["г", "g"],
  ["д", "d"],
  ["ђ", "đ"],
  ["е", "e"],
  ["ж", "ž"],
  ["з", "z"],
  ["и", "i"],
  ["ј", "j"],
  ["к", "k"],
  ["л", "l"],
  ["љ", "lj"],
  ["м", "m"],
  ["н", "n"],
  ["њ", "nj"],
  ["о", "o"],
  ["п", "p"],
  ["р", "r"],
  ["с", "s"],
  ["т", "t"],
  ["ћ", "ć"],
  ["у", "u"],
  ["ф", "f"],
  ["х", "h"],
  ["ц", "c"],
  ["ч", "č"],
  ["џ", "dž"],
  ["ш", "š"],
]);

/**
 * Serbian Latin is a 1:1 map from Serbian Cyrillic. DeepL `SR` has no Latin target.
 *
 * @param {string} text
 * @returns {string}
 */
export function serbianCyrillicToLatin(text) {
  return [...text]
    .map((char, index, chars) => {
      const mapped = CYRILLIC_TO_LATIN.get(char);
      if (!mapped) {
        return char;
      }
      if (mapped.length === 1) {
        return mapped;
      }
      const prev = chars[index - 1] ?? "";
      const next = chars[index + 1] ?? "";
      const prevUpper = prev !== prev.toLowerCase() && prev === prev.toUpperCase();
      const nextUpper = next !== next.toLowerCase() && next === next.toUpperCase();
      if (char === char.toUpperCase() && (nextUpper || prevUpper || next === "")) {
        return mapped.toUpperCase();
      }
      return mapped;
    })
    .join("");
}

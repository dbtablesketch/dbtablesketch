// What an avatar shows of a name (RT-02.1).

/** Shown for somebody who gave no name. */
export const noNameSign = "?";

const letterOrDigit = /[\p{L}\p{N}]/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The first letter or digit of a word with its marks, or its first sign when it has neither. */
function firstLetterOf(word: string): string {
  const signs = [...graphemes.segment(word)].map(({ segment }) => segment);
  return signs.find((sign) => letterOrDigit.test(sign)) ?? signs[0] ?? "";
}

/** The first letters of the first and the last word; one letter for a single word. */
export function initials(name: string): string {
  const words = name.split(/\s+/u).filter((word) => word !== "");
  const [firstWord] = words;
  if (firstWord === undefined) {
    return noNameSign;
  }
  const shownWords = words.length === 1 ? [firstWord] : [firstWord, words.at(-1)!];
  return shownWords.map((word) => firstLetterOf(word).toLocaleUpperCase()).join("");
}

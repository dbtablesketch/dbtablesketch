// How long a message may be (DS-10.4), counted in code points as the server does.

export const longestMessage = 10_000;
/** From here on the field shows the count. */
const countShownFrom = 9_000;

/** The count to show, null while the text is far from the limit. */
export function shownCharacterCount(text: string): number | null {
  // It never has more code points than units.
  if (text.length < countShownFrom) {
    return null;
  }
  const characterCount = [...text].length;
  return characterCount < countShownFrom ? null : characterCount;
}

/** Whether the server would take the text. */
export function canBeSent(text: string): boolean {
  return text.trim() !== "" && (shownCharacterCount(text) ?? 0) <= longestMessage;
}

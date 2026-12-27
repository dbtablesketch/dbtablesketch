// What a person is told of the characters no embedded font has: on the data dictionary's cover
// (DC-05.3), and after the download of a diagram's PDF (EX-15), which has no cover.
import { missingCharactersMessage } from "#lib/i18n/missing-characters-message.ts";

/** How many missing characters are named. */
const namedCharacterCount = 24;

/** The sentence about these characters, or null when there are none. */
export function missingCharactersText(missingCharacters: readonly string[]): string | null {
  if (missingCharacters.length === 0) {
    return null;
  }
  const codes = missingCharacters
    .slice(0, namedCharacterCount)
    .map(
      (character) => `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
    );
  return missingCharactersMessage(missingCharacters.length, codes);
}

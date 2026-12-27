/** When a PDF's fonts lack characters: they are drawn as a box, and copy as they are. */
export function missingCharactersMessage(count: number, codes: readonly string[]): string {
  return (
    `${count === 1 ? "1 character is" : `${count.toLocaleString("en")} characters are`} not in this file's fonts and shown as a box: ` +
    `${codes.join(", ")}${count > codes.length ? ` and ${(count - codes.length).toLocaleString("en")} more` : ""}. ` +
    "Copied text still has them."
  );
}

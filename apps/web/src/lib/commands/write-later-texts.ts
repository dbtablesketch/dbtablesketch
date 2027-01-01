// A copy whose text is still being made. Safari takes only a write that begins while the click or key
// press is handled, so the write begins at once and gets its text when that is there.

/**
 * Puts the texts on the clipboard, each under its media type; `text/plain` is one of them. False when
 * there turned out to be nothing to copy (null). Throws when the browser refuses, as on a server
 * without HTTPS.
 */
export async function writeLaterTexts(
  texts: { "text/plain": Promise<string | null> } & Record<string, Promise<string | null>>,
): Promise<boolean> {
  const writing = write(texts);
  // Waited for below, but only when there is a text.
  writing.catch(() => {});
  if ((await texts["text/plain"]) === null) {
    return false;
  }
  await writing;
  return true;
}

async function write(texts: Record<string, Promise<string | null>>): Promise<void> {
  if (typeof ClipboardItem === "undefined") {
    const text = await texts["text/plain"];
    if (typeof text === "string") {
      await navigator.clipboard.writeText(text);
    }
    return;
  }
  const files = Object.entries(texts).map(([mediaType, text]) => {
    const file = asFile(text, mediaType);
    // The browser says it too, unless it refused the write before it looked at the file.
    file.catch(() => {});
    return [mediaType, file] as const;
  });
  await navigator.clipboard.write([new ClipboardItem(Object.fromEntries(files))]);
}

async function asFile(laterText: Promise<string | null>, mediaType: string): Promise<Blob> {
  const text = await laterText;
  if (text === null) {
    throw new Error("There is nothing to copy.");
  }
  return new Blob([text], { type: mediaType });
}

// A text that a person typed and that only a notice still has: short enough to read there, and
// whole for the clipboard.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { liveMessages } from "#lib/i18n/live-messages.ts";

const texts = liveMessages.deletedByOthers;
/** The longest part of a typed text that a notice shows; Copy takes all of it. */
export const longestShownText = 80;

/** The text on one line, cut when it is long. */
export function shortened(text: string, mostCharacters = longestShownText): string {
  const characters = [...text.replaceAll(/\s+/g, " ").trim()];
  return characters.length > mostCharacters
    ? `${characters.slice(0, mostCharacters).join("")}...`
    : characters.join("");
}

export async function copyTypedText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(texts.typedCopied);
  } catch {
    toast.error(texts.typedNotCopied);
  }
}

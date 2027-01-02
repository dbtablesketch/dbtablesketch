// Copying a text, such as a link, and saying so.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { writeLaterTexts } from "#lib/commands/write-later-texts.ts";

export type CopyWords = {
  copied: string;
  notCopied: string;
  /** What the person can do instead. */
  copyByHand: string;
};

/**
 * Copies the text and says so. False when the browser refuses, as on a server without HTTPS. A text
 * that is still being made is given as a promise; when that is null, nothing is copied or said.
 */
export async function copyText(
  text: string | Promise<string | null>,
  words: CopyWords,
): Promise<boolean> {
  try {
    if (typeof text === "string") {
      await navigator.clipboard.writeText(text);
    } else if (!(await writeLaterTexts({ "text/plain": text }))) {
      return false;
    }
  } catch {
    toast.error(words.notCopied, { description: words.copyByHand });
    return false;
  }
  toast.success(words.copied);
  return true;
}

// The notice that somebody else deleted what a person had open or held (RT-01.8), with what they were
// typing about it, which they can copy. Shared with the design preview.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { liveMessages } from "#lib/i18n/live-messages.ts";

export type RemovedKind = "table" | "column" | "relationship" | "group" | "note";

export type RemovalNotice = {
  /** The name of the person, or what stands for it. */
  person: string;
  kind: RemovedKind;
  /** How many selected objects went; the sentence names the kind for one alone. */
  count: number;
  typedText: string | null;
};

const texts = liveMessages.deletedByOthers;
/** The longest part of a typed text that the notice shows; Copy takes all of it. */
const longestShownText = 80;

/** The notice's sentence. */
export function removalSentence({ person, kind, count }: Omit<RemovalNotice, "typedText">): string {
  return count > 1 ? texts.several(person, count) : texts.one(person, kind);
}

function shortened(text: string): string {
  const characters = [...text];
  return characters.length > longestShownText
    ? `${characters.slice(0, longestShownText).join("")}...`
    : text;
}

async function copyTypedText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(texts.typedCopied);
  } catch {
    toast.error(texts.typedNotCopied);
  }
}

export function showRemovalNotice(notice: RemovalNotice): void {
  const { typedText } = notice;
  if (typedText === null) {
    toast(removalSentence(notice), { duration: 8000 });
    return;
  }
  toast(removalSentence(notice), {
    description: texts.typed(shortened(typedText)),
    // It is the only place that still has the text.
    duration: Infinity,
    closeButton: true,
    action: { label: texts.copyTyped, onClick: () => void copyTypedText(typedText) },
  });
}

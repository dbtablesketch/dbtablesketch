// The notice that somebody else deleted what a person had open or held (RT-01.8), with what they were
// typing about it, which they can copy. Shared with the design preview.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { liveMessages } from "#lib/i18n/live-messages.ts";

import { copyTypedText, shortened } from "./typed-text.ts";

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

/** The notice's sentence. */
export function removalSentence({ person, kind, count }: Omit<RemovalNotice, "typedText">): string {
  return count > 1 ? texts.several(person, count) : texts.one(person, kind);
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

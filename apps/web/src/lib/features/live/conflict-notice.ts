// The notice about changes that met somebody else's at the same moment (RT-01.4 to RT-01.6): one for
// all that came with a message, with the first in full. Shared with the design preview.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { liveMessages } from "#lib/i18n/live-messages.ts";

import { copyTypedText, shortened } from "./typed-text.ts";

/** What became of one change. */
export type Conflict = {
  /** The sentence for people. */
  text: string;
  /** What the person had written and is not in the diagram any more. */
  lostText: string | null;
  /** Whether the sentence leaves that text out. */
  isLostTextUnsaid?: boolean;
};

const texts = liveMessages.conflicts;

/** The words of the notice, with every text that Copy takes. */
export function conflictNoticeWords(conflicts: readonly Conflict[]): {
  title: string;
  description: string | undefined;
  lostText: string | null;
} {
  const [first] = conflicts;
  const others = conflicts.length - 1;
  const lostTexts = conflicts.flatMap(({ lostText }) => (lostText === null ? [] : [lostText]));
  const isWrittenShown = first?.isLostTextUnsaid === true && first.lostText !== null;
  return {
    title: [first?.text, ...(others > 0 ? [texts.more(others)] : [])].join(" "),
    description: isWrittenShown ? texts.written(shortened(first.lostText ?? "")) : undefined,
    lostText: lostTexts.length === 0 ? null : lostTexts.join("\n\n"),
  };
}

export function showConflictNotice(conflicts: readonly Conflict[]): void {
  const { title, description, lostText } = conflictNoticeWords(conflicts);
  if (lostText === null) {
    toast(title, { description, duration: 12_000, closeButton: true });
    return;
  }
  toast(title, {
    description,
    // It is the only place that still has the text.
    duration: Infinity,
    closeButton: true,
    action: {
      label: liveMessages.deletedByOthers.copyTyped,
      onClick: () => void copyTypedText(lostText),
    },
  });
}

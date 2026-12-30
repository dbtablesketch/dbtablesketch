// What a quick action does in the chat (AI-02.1): Review and Explain are whole messages, Generate and Add
// only begin one, since they need the person's own words.
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

import type { QuickMessage } from "./assistant-chat.ts";
import type { ChosenQuickAction, QuickActionId } from "./quick-actions.ts";

const { beginnings, wholeMessages } = assistantMessages.quickActions;

/** The message that is sent at once; null for an action that begins one in the field. */
export function wholeMessageOf({ id, tableIds }: ChosenQuickAction): QuickMessage | null {
  return id === "review" || id === "explain"
    ? {
        text: wholeMessages[id](tableIds.length),
        aboutTableIds: tableIds,
        isReview: id === "review",
      }
    : null;
}

/**
 * The field's text once an action that begins a message was put into it. What the person typed stays
 * behind the beginning, and the beginning of another action makes room for the new one.
 */
export function draftWithQuickAction(
  draft: string,
  id: Exclude<QuickActionId, "review" | "explain">,
): string {
  const earlierBeginning = Object.values(beginnings).find((beginning) =>
    draft.startsWith(beginning),
  );
  const ownWords = draft.slice(earlierBeginning?.length ?? 0);
  return beginnings[id] + (ownWords.trim() === "" ? "" : ownWords);
}

// What a quick action does in the chat (AI-02.1): Review and Explain are whole messages, Generate and Add
// only begin one, since they need the person's own words.
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

import type { ChosenQuickAction } from "./quick-actions.ts";

const { beginnings, wholeMessages } = assistantMessages.quickActions;

/** The message that is sent at once; null for an action that begins one in the field. */
export function wholeMessageOf({ id, tableIds }: ChosenQuickAction): string | null {
  return id === "review" || id === "explain" ? wholeMessages[id](tableIds.length) : null;
}

/**
 * The field's text once a quick action was put into it. What the person typed stays behind a beginning,
 * and the beginning of another action makes room for the new one.
 */
export function draftWithQuickAction(draft: string, action: ChosenQuickAction): string {
  if (action.id === "review" || action.id === "explain") {
    return draft.trim() === "" ? wholeMessages[action.id](action.tableIds.length) : draft;
  }
  const earlierBeginning = Object.values(beginnings).find((beginning) =>
    draft.startsWith(beginning),
  );
  const ownWords = draft.slice(earlierBeginning?.length ?? 0);
  return beginnings[action.id] + (ownWords.trim() === "" ? "" : ownWords);
}

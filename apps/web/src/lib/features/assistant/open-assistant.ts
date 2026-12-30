// What the AI tab of the editor needs, in one import: the panel with the Markdown parser, the chat and
// its requests (AI-01.7).
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { AssistantClient } from "#lib/server-api/assistant-client.ts";
import type { ShownProvider } from "#lib/server-api/shown-provider-client.ts";

import { AssistantChatState, type AssistantChatPorts } from "./assistant-chat-state.svelte.ts";
import { hasAssistantConsent, keepAssistantConsent } from "./assistant-consent.ts";
import AssistantPanel from "./assistant-panel.svelte";
import { createSuggestionReview, type SuggestionReviewPorts } from "./suggestion-review.ts";

export type OpenedAssistant = {
  AssistantPanel: typeof AssistantPanel;
  chat: AssistantChatState;
  /** Whose chat it is. */
  accountId: string;
};

/** What the chat asks of the editor around it. */
export type AssistantChatSurroundings = Pick<
  AssistantChatPorts,
  "readProvider" | "whenStored" | "selectedTableIds" | "undoHistory"
> &
  SuggestionReviewPorts & {
    /** Whether the server has the diagram: one that was never saved cannot be asked about (AI-01.5). */
    isSaved: () => boolean;
  };

export function openAssistant(
  diagramId: string,
  { accountId, provider }: ShownProvider,
  { isSaved, changeReview, readDiagram, ...surroundings }: AssistantChatSurroundings,
): OpenedAssistant {
  const client = new AssistantClient(diagramId, messages.accountPages);
  return {
    AssistantPanel,
    chat: new AssistantChatState({
      ...surroundings,
      provider,
      hasConsent: (host) => hasAssistantConsent(accountId, host),
      keepConsent: (host) => keepAssistantConsent(accountId, host),
      closedReason: () => (isSaved() ? null : assistantMessages.notSaved),
      ask: (question, signal) => client.ask(question, signal),
      ...createSuggestionReview({ changeReview, readDiagram }),
    }),
    accountId,
  };
}

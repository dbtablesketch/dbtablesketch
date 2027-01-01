// What the AI tab of the editor needs, in one import: the panel with the Markdown parser, the chat and
// its requests (AI-01.7).
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { AssistantClient } from "#lib/server-api/assistant-client.ts";
import { AssistantChats } from "#lib/storage/assistant-chats.ts";
import type { ShownProvider } from "#lib/server-api/shown-provider-client.ts";

import { answerCards, needsAnswerCards } from "./answer-cards-loading.svelte.ts";
import { AssistantChatState, type AssistantChatPorts } from "./assistant-chat-state.svelte.ts";
import { hasAssistantConsent, keepAssistantConsent } from "./assistant-consent.ts";
import AssistantPanel from "./assistant-panel.svelte";
import { suggestionReviewLoadedLater } from "./suggestion-review-loading.ts";
import type { SuggestionReviewPorts } from "./suggestion-review.ts";

export type OpenedAssistant = {
  AssistantPanel: typeof AssistantPanel;
  chat: AssistantChatState;
  /** Whose chat it is. */
  accountId: string;
};

/** What the chat asks of the editor around it. */
export type AssistantChatSurroundings = Pick<
  AssistantChatPorts,
  "readProvider" | "whenStored" | "selectedTableIds" | "followDiagram" | "arrange" | "undoHistory"
> &
  SuggestionReviewPorts & {
    /** Whether the server has the diagram: one that was never saved cannot be asked about (AI-01.5). */
    isSaved: () => boolean;
  };

/** Opens the panel's chat as this browser has it for the account and the diagram (AI-09.1). */
export async function openAssistant(
  diagramId: string,
  { accountId, provider, messagesLeft }: ShownProvider,
  { isSaved, changeReview, readDiagram, ...surroundings }: AssistantChatSurroundings,
): Promise<OpenedAssistant> {
  const client = new AssistantClient(diagramId, messages.accountPages);
  const chats = new AssistantChats();
  const owner = { accountId, diagramId };
  const chat = new AssistantChatState({
    ...surroundings,
    provider,
    messagesLeft,
    hasConsent: (asked) => hasAssistantConsent(accountId, asked),
    keepConsent: (asked) => keepAssistantConsent(accountId, asked),
    closedReason: () => (isSaved() ? null : assistantMessages.notSaved),
    ask: (question, signal) => client.ask(question, signal),
    ...suggestionReviewLoadedLater({ changeReview, readDiagram }),
    chatPlace: {
      read: () => chats.read(owner),
      write: (keptChat, options) => chats.write(owner, keptChat, options),
      remove: (options) => chats.remove(owner, options),
      follow: (listener) => chats.follow(owner, listener),
    },
  });
  await chat.open();
  if (chat.messages.some(needsAnswerCards)) {
    // Before the panel is drawn, so that nothing in it moves when they come.
    await answerCards.load();
  }
  return { AssistantPanel, chat, accountId };
}

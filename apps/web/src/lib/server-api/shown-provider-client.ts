// Where the signed-in person's questions to the assistant go now (AI-01.4, AI-01.6): the host and the
// model, whose key pays (AI-13.4) and the messages they have left today (AI-11.6), which
// `GET /api/auth/session` tells with who they are, and nothing while there is no assistant for them, but
// whether a key of their own would bring one (AI-13.6). A file of its own, so that a build without the
// assistant has none of it.
import type { AssistantProvider } from "#lib/features/assistant/assistant-chat.ts";
import {
  AuthRequestError,
  ServerApiRequester,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

/** Whose questions go where. The person's consent is kept for both (AI-01.6). */
export type ShownProvider = {
  accountId: string;
  provider: AssistantProvider;
  /** Null when there is no limit for a day. */
  messagesLeft: number | null;
};

/** What a person has of the assistant. */
export type AssistantAccess = {
  /** Null when there is none for them, and for somebody who is not signed in. */
  shownProvider: ShownProvider | null;
  /** Whether they could use a key of their own and do not. */
  canUseOwnKey: boolean;
};

/** Reads it once for an editor: a changed setting reaches an open one at its next load (AI-01.4). */
export class ShownProviderClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  async readAssistantAccess(): Promise<AssistantAccess> {
    try {
      const { user, assistant, ...answer } = await this.#requester.send<{
        user?: { id?: unknown };
        assistant?: {
          host?: unknown;
          model?: unknown;
          key_owner?: unknown;
          messages_left?: unknown;
        };
        can_use_own_ai_key?: unknown;
      }>("GET", "/api/auth/session");
      const canUseOwnKey = answer.can_use_own_ai_key === true;
      const accountId = user?.id;
      const { host, model, messages_left: messagesLeft } = assistant ?? {};
      if (typeof accountId !== "string" || typeof host !== "string" || typeof model !== "string") {
        return { shownProvider: null, canUseOwnKey };
      }
      const keyOwner = keyOwnerToShow(assistant?.key_owner, canUseOwnKey);
      return {
        shownProvider: {
          accountId,
          provider: { host, model, ...(keyOwner && { keyOwner }) },
          messagesLeft: typeof messagesLeft === "number" ? messagesLeft : null,
        },
        canUseOwnKey,
      };
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        return { shownProvider: null, canUseOwnKey: false };
      }
      throw error;
    }
  }
}

/** The instance's key is named only where the person could use their own in its place. */
function keyOwnerToShow(
  keyOwner: unknown,
  canUseOwnKey: boolean,
): AssistantProvider["keyOwner"] | null {
  if (keyOwner === "own") {
    return "own";
  }
  return keyOwner === "instance" && canUseOwnKey ? "instance" : null;
}

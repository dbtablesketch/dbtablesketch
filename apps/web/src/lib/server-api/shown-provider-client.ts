// Where the signed-in person's questions to the assistant go now (AI-01.4, AI-01.6): the host and the
// model, with the messages they have left today (AI-11.6), which `GET /api/auth/session` tells with who they are, and nothing while the assistant is off. A
// file of its own, so that a build without the assistant has none of it.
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

/** Reads it once for an editor: a changed setting reaches an open one at its next load (AI-01.4). */
export class ShownProviderClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** Null while the assistant is off and for somebody who is not signed in. */
  async readShownProvider(): Promise<ShownProvider | null> {
    try {
      const { user, assistant } = await this.#requester.send<{
        user?: { id?: unknown };
        assistant?: { host?: unknown; model?: unknown; messages_left?: unknown };
      }>("GET", "/api/auth/session");
      const accountId = user?.id;
      const { host, model, messages_left: messagesLeft } = assistant ?? {};
      return typeof accountId === "string" && typeof host === "string" && typeof model === "string"
        ? {
            accountId,
            provider: { host, model },
            messagesLeft: typeof messagesLeft === "number" ? messagesLeft : null,
          }
        : null;
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 401) {
        return null;
      }
      throw error;
    }
  }
}

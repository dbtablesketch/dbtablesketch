// The embed of a private diagram (SH-05): the connecting window gets a token with the session's
// cookie, and the frame reads the diagram with the token. The token is only ever in an answer's body
// and in the `Authorization` header, never in an address or an error.
import { ServerApiRequester } from "./server-api-request.ts";
import {
  answerWaitMilliseconds,
  readDiagramAnswer,
  type SharedDiagramAnswer,
  type SharingClientMessages,
} from "./sharing-client.ts";

/** What `GET /api/embedded-diagrams/{diagram_id}` says to a token. */
export type EmbeddedDiagramAnswer =
  | Exclude<SharedDiagramAnswer, { kind: "not_shared" }>
  /** The token is over, or the session it came from has ended (SH-05.6). */
  | { kind: "signed_out" }
  /** The person cannot open the diagram, or it is not there: the server does not say which. */
  | { kind: "no_access" };

export class EmbedClient {
  readonly #messages: SharingClientMessages;
  readonly #requester: ServerApiRequester;
  readonly #fetchFunction: typeof fetch;

  constructor(messages: SharingClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
    // Called through a function, since `fetch` taken off `globalThis` throws "Illegal invocation".
    this.#fetchFunction = fetchFunction ?? ((input, init) => globalThis.fetch(input, init));
  }

  /** A token that reads this one diagram (SH-05.4). Throws `AuthRequestError`. */
  async createToken(diagramId: string): Promise<string> {
    const path = `/api/diagrams/${encodeURIComponent(diagramId)}/embed-tokens`;
    const { token } = await this.#requester.send<{ token: string }>("POST", path);
    return token;
  }

  /** Reads the diagram, or only whether it changed since `entityTag`. Throws when neither came. */
  async readDiagram(
    diagramId: string,
    token: string,
    entityTag: string | null,
  ): Promise<EmbeddedDiagramAnswer> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    };
    if (entityTag !== null) {
      headers["If-None-Match"] = entityTag;
    }
    let response: Response;
    let answerBytes: ArrayBuffer;
    try {
      response = await this.#fetchFunction(
        `/api/embedded-diagrams/${encodeURIComponent(diagramId)}`,
        {
          // The token alone says who asks, and the browser keeps no copy of a private diagram.
          credentials: "omit",
          cache: "no-store",
          headers,
          signal: AbortSignal.timeout(answerWaitMilliseconds),
        },
      );
      answerBytes = await response.arrayBuffer();
    } catch (error) {
      throw new Error(this.#messages.unreachable, { cause: error });
    }
    if (response.status === 401 && isUnauthenticated(answerBytes)) {
      return { kind: "signed_out" };
    }
    const answer = await readDiagramAnswer(response, answerBytes, this.#messages.unexpectedAnswer);
    return answer.kind === "not_shared" ? { kind: "no_access" } : answer;
  }
}

/** The server's own 401; a proxy that asks for a password says nothing about the token. */
function isUnauthenticated(answerBytes: ArrayBuffer): boolean {
  try {
    const body = JSON.parse(new TextDecoder().decode(answerBytes)) as {
      error?: { code?: unknown } | null;
    } | null;
    return body?.error?.code === "unauthenticated";
  } catch {
    return false;
  }
}

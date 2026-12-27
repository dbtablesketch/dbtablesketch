// The window a private diagram's frame opens (SH-05.3, SH-05.4): the session's cookie works here, so
// it gets a token at once, posts it to the frame and closes. It posts to its own origin only, so a
// page of another site that opens it receives nothing.
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { createEmbedTokenMessage, type EmbedTokenMessage } from "./embed-token-message.ts";

/**
 * How long the window stays after its message. The frame closes it when it has the token: a window
 * that closed first could leave the message without the sender the frame looks for.
 */
export const closeAfterMilliseconds = 1_000;

export type ConnectEmbedState =
  | { kind: "connecting" }
  | { kind: "connected" }
  | { kind: "no_access" }
  /** Not opened by a frame, or for no diagram: there is nobody to make a token for. */
  | { kind: "opened_alone" }
  | { kind: "not_connected"; reason: string };

type ConnectEmbedOptions = {
  diagramId: string | null;
  /** This server's origin, the only one the token is posted to. */
  origin: string;
  opener: { postMessage: (message: EmbedTokenMessage, targetOrigin: string) => void } | null;
  createToken: (diagramId: string) => Promise<string>;
  /** The session ended after the server served the page. */
  goToSignIn: () => void;
  closeWindow: () => void;
};

export class ConnectEmbed {
  state = $state.raw<ConnectEmbedState>({ kind: "connecting" });

  readonly #options: ConnectEmbedOptions;

  constructor(options: ConnectEmbedOptions) {
    this.#options = options;
  }

  async connect(): Promise<void> {
    const { diagramId, origin, opener, createToken, goToSignIn, closeWindow } = this.#options;
    if (opener === null || diagramId === null || diagramId === "") {
      this.state = { kind: "opened_alone" };
      return;
    }
    this.state = { kind: "connecting" };
    try {
      const token = await createToken(diagramId);
      opener.postMessage(createEmbedTokenMessage(diagramId, token), origin);
    } catch (error) {
      const code = error instanceof AuthRequestError ? error.code : null;
      if (code === "unauthenticated") {
        goToSignIn();
      } else if (code === "not_found") {
        this.state = { kind: "no_access" };
      } else {
        this.state = { kind: "not_connected", reason: (error as Error).message };
      }
      return;
    }
    this.state = { kind: "connected" };
    setTimeout(closeWindow, closeAfterMilliseconds);
  }
}

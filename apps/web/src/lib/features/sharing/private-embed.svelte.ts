// The embed of a private diagram in another site's page (SH-05). The session's cookie is not sent for
// a frame of another site (decision D24), so Sign in opens a window where it is, and that window
// hands over a token. The token stays in this object: a page loaded again asks to sign in again.
import type { EmbeddedDiagramAnswer } from "#lib/server-api/embed-client.ts";
import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";

import { readEmbedToken } from "./embed-token-message.ts";

/** How often it looks whether the window was closed, which no event tells. */
export const windowCheckMilliseconds = 500;

export type PrivateEmbedState =
  | { kind: "signed_out"; isWindowBlocked: boolean }
  /** The window is open. */
  | { kind: "connecting" }
  | { kind: "connected"; token: string }
  | { kind: "no_access" };

/** The part of the opened window the frame uses. */
export type ConnectWindow = Pick<Window, "closed" | "focus" | "close">;

type PrivateEmbedOptions = {
  diagramId: string;
  /** This server's origin, the only one a token is taken from. */
  origin: string;
  /** Opens `/connect-embed`; null when the browser gives no window. */
  openWindow: () => ConnectWindow | null;
  read: (token: string, entityTag: string | null) => Promise<EmbeddedDiagramAnswer>;
  /** Where messages arrive, `window` but for tests. */
  messageTarget?: Pick<EventTarget, "addEventListener" | "removeEventListener">;
};

export class PrivateEmbed {
  state = $state.raw<PrivateEmbedState>({ kind: "signed_out", isWindowBlocked: false });

  readonly #options: PrivateEmbedOptions;
  readonly #messageTarget: Pick<EventTarget, "addEventListener" | "removeEventListener">;
  #connectWindow: ConnectWindow | null = null;
  #windowCheck: ReturnType<typeof setInterval> | undefined;

  constructor(options: PrivateEmbedOptions) {
    this.#options = options;
    this.#messageTarget = options.messageTarget ?? window;
  }

  /** Starts listening for the window's message. */
  open(): void {
    this.#messageTarget.addEventListener("message", this.#takeMessage);
  }

  close(): void {
    this.#messageTarget.removeEventListener("message", this.#takeMessage);
    clearInterval(this.#windowCheck);
  }

  /** Opens the window, or shows the one still open. Call it in a click, before anything waits. */
  signIn(): void {
    if (this.state.kind === "connecting" && this.#connectWindow?.closed === false) {
      this.#connectWindow.focus();
      return;
    }
    clearInterval(this.#windowCheck);
    this.#connectWindow = this.#options.openWindow();
    if (this.#connectWindow === null || this.#connectWindow.closed) {
      this.state = { kind: "signed_out", isWindowBlocked: true };
      return;
    }
    this.state = { kind: "connecting" };
    this.#windowCheck = setInterval(() => this.#followWindow(), windowCheckMilliseconds);
  }

  /** Shows the diagram the token reads. */
  takeToken(token: string): void {
    clearInterval(this.#windowCheck);
    this.#connectWindow?.close();
    this.#connectWindow = null;
    this.state = { kind: "connected", token };
  }

  /**
   * Reads the diagram for its canvas. When the token no longer reads it, the state says so, which
   * takes the canvas off the page, and the canvas hears that nothing changed.
   */
  async readDiagram(token: string, entityTag: string | null): Promise<SharedDiagramAnswer> {
    const answer = await this.#options.read(token, entityTag);
    if (answer.kind !== "signed_out" && answer.kind !== "no_access") {
      return answer;
    }
    // An answer to an earlier token says nothing about this one.
    if (this.state.kind === "connected" && this.state.token === token) {
      this.state =
        answer.kind === "signed_out"
          ? { kind: "signed_out", isWindowBlocked: false }
          : { kind: "no_access" };
    }
    return { kind: "unchanged" };
  }

  /** Closed without a token, it can be opened again. A message still on its way is taken after it. */
  #followWindow(): void {
    if (this.#connectWindow?.closed === false) {
      return;
    }
    clearInterval(this.#windowCheck);
    this.state = { kind: "signed_out", isWindowBlocked: false };
  }

  readonly #takeMessage = (event: Event): void => {
    const token = readEmbedToken(event as MessageEvent<unknown>, {
      origin: this.#options.origin,
      connectWindow: this.#connectWindow,
      diagramId: this.#options.diagramId,
    });
    if (token !== null) {
      this.takeToken(token);
    }
  };
}

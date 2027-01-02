// The page of a confirmation link (AC-06.1): it confirms the email of whoever is signed in, and asks
// to sign in first when nobody is.
import { isRefusal, isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { messages } from "#lib/i18n/en.ts";
import type { AuthUser } from "#lib/server-api/auth-client.ts";

export type ConfirmEmailView =
  | { kind: "confirming" }
  | { kind: "link-missing" }
  | { kind: "signed-out" }
  | { kind: "confirmed"; email: string }
  /** Used, replaced, expired, or for another account: the server does not say which. */
  | { kind: "not-working"; email: string }
  | { kind: "failed"; reason: string };

export type ConfirmEmailPorts = {
  /** The signed-in user, or null. */
  currentUser(): Promise<AuthUser | null>;
  confirmEmail(token: string): Promise<void>;
  signOut(): Promise<void>;
  /** The token was used, so nothing may keep it. */
  forgetToken(): void;
  /** Opens the sign-in page, which leads back here. */
  onSignedOut(): void;
};

export class ConfirmEmailState {
  view = $state.raw<ConfirmEmailView>({ kind: "confirming" });

  readonly #ports: ConfirmEmailPorts;
  #token: string | null = null;
  /** Counts the opened links, so an answer for an earlier one changes nothing. */
  #openedCount = 0;

  constructor(ports: ConfirmEmailPorts) {
    this.#ports = ports;
  }

  async open(token: string | null): Promise<void> {
    this.#token = token;
    const openedCount = ++this.#openedCount;
    if (token === null) {
      this.view = { kind: "link-missing" };
      return;
    }
    this.view = { kind: "confirming" };
    const nextView = await this.#confirm(token);
    if (openedCount !== this.#openedCount) {
      return;
    }
    if (nextView.kind === "confirmed") {
      this.#token = null;
      this.#ports.forgetToken();
    }
    this.view = nextView;
  }

  async tryAgain(): Promise<void> {
    await this.open(this.#token);
  }

  /** Ends the session of the wrong account; the tab keeps the token for the right one. */
  async useOtherAccount(): Promise<void> {
    try {
      await this.#ports.signOut();
    } catch (error) {
      // A session that already ended is signed out all the same.
      if (!isSignedOut(error)) {
        this.view = { kind: "failed", reason: this.#reasonOf(error) };
        return;
      }
    }
    this.#ports.onSignedOut();
  }

  async #confirm(token: string): Promise<ConfirmEmailView> {
    let email = "";
    try {
      const user = await this.#ports.currentUser();
      if (user === null) {
        return { kind: "signed-out" };
      }
      ({ email } = user);
      await this.#ports.confirmEmail(token);
      return { kind: "confirmed", email };
    } catch (error) {
      if (isSignedOut(error)) {
        return { kind: "signed-out" };
      }
      return isRefusal(error, "confirmation_not_found")
        ? { kind: "not-working", email }
        : { kind: "failed", reason: this.#reasonOf(error) };
    }
  }

  #reasonOf(error: unknown): string {
    return problemMessageOf(error, messages.accountPages.unexpectedAnswer);
  }
}

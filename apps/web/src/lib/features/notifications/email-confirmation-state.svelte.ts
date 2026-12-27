// Whether the account's email is confirmed, and sending the mail that confirms it (AC-06.1), for
// /settings/account and /settings/notifications. The requests come in as functions, so the design
// preview shares it.
import { isRefusal, isSignedOut } from "#lib/features/teams/request-problem.ts";
import { messages } from "#lib/i18n/en.ts";
import type { AccountUser } from "#lib/server-api/account-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

export type EmailConfirmationPorts = {
  readAccount(): Promise<AccountUser>;
  sendConfirmation(): Promise<void>;
  /** The session ended while the page was open. */
  onSignedOut(): void;
};

export class EmailConfirmationState {
  /** Null until it is known, and when it could not be read: the page then says nothing about it. */
  account = $state.raw<AccountUser | null>(null);
  isSending = $state(false);
  isSent = $state(false);
  problem = $state.raw<string[] | null>(null);

  readonly #ports: EmailConfirmationPorts;

  constructor(ports: EmailConfirmationPorts) {
    this.#ports = ports;
  }

  async load(): Promise<void> {
    try {
      this.follow(await this.#ports.readAccount());
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
      }
    }
  }

  /** Takes the account as the server answered it, such as after its email was changed. */
  follow(account: AccountUser): void {
    if (account.email !== this.account?.email) {
      this.isSent = false;
      this.problem = null;
    }
    this.account = account;
  }

  async send(): Promise<void> {
    const { account } = this;
    if (this.isSending || account === null) {
      return;
    }
    this.isSending = true;
    this.isSent = false;
    this.problem = null;
    try {
      await this.#ports.sendConfirmation();
      this.isSent = true;
    } catch (error) {
      if (isSignedOut(error)) {
        this.#ports.onSignedOut();
      } else if (isRefusal(error, "email_already_confirmed")) {
        // It was confirmed in another tab.
        this.account = { ...account, email_confirmed: true };
      } else {
        this.problem = problemLinesOf(error);
      }
    } finally {
      this.isSending = false;
    }
  }
}

/** The server's message and when to try again, where it says so. */
function problemLinesOf(error: unknown): string[] {
  const { unexpectedAnswer, signInAgainIn } = messages.accountPages;
  if (!(error instanceof AuthRequestError)) {
    return [unexpectedAnswer];
  }
  return error.retryAfterSeconds === null
    ? [error.message]
    : [error.message, signInAgainIn(error.retryAfterSeconds)];
}

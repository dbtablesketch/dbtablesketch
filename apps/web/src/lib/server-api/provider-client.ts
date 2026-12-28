// The way to the sign-in provider for the server build's pages (TM-08): from an invitation, to connect
// the account or to disconnect it, and to sign in again. Each way answers the provider's address, which
// the page then opens. Every failure is an `AuthRequestError` (server-api-request.ts).
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

import { webAddress } from "./auth-client.ts";

const providerPath = "/api/auth/oidc";

/**
 * Where "Continue with <name>" leads on /login (TM-08.2). It is opened as a page: the server leads on to
 * the provider, and afterwards to `next`, which it checks itself.
 */
export function providerSignInAddress(next: string | null): string {
  const query = next === null ? "" : `?next=${encodeURIComponent(next)}`;
  return `${providerPath}/start${query}`;
}

/** The provider endpoints of the pages, on a `fetch` that tests can replace. */
export class ProviderClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `POST /start` with an invitation (TM-08.5): its token is in the body, never in an address. */
  async startWithInvitation(token: string, next: string): Promise<string> {
    return this.#start("start", { invitation_token: token, next });
  }

  /** `POST /connect` (TM-08.6): 422 `wrong_password`, 409 `already_connected`. */
  async connect(currentPassword: string): Promise<string> {
    return this.#start("connect", { current_password: currentPassword });
  }

  /** `POST /sign-in-again` (TM-08.9): afterwards the provider leads to `next`. */
  async signInAgain(next: string): Promise<string> {
    return this.#start("sign-in-again", { next });
  }

  /** `POST /disconnect` (TM-08.6): 422 `wrong_password`, 409 `last_sign_in_method`. */
  async disconnect(currentPassword: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", `${providerPath}/disconnect`, {
      current_password: currentPassword,
    });
  }

  async #start(way: string, body: Record<string, string>): Promise<string> {
    const answer = await this.#requester.send<{ provider_address?: unknown }>(
      "POST",
      `${providerPath}/${way}`,
      body,
    );
    const address = answer.provider_address;
    if (typeof address !== "string" || !webAddress.test(address)) {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return address;
  }
}

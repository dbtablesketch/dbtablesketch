// The password reset's endpoints (AC-05) for /forgot-password and /reset-password. The token goes in
// the body only, never in an address. Every failure is an `AuthRequestError`.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

const passwordResetPath = "/api/auth/password-reset";

/** The token of a reset link with the password to set. */
export type NewPasswordDetails = { token: string; password: string };

export class PasswordResetClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `POST`: asks for a link. The answer is the same whether or not the address has an account. */
  async requestLink(email: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", passwordResetPath, { email });
  }

  /** `PUT`: sets the password and ends every session of the account; signs nobody in. */
  async setNewPassword({ token, password }: NewPasswordDetails): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", passwordResetPath, { token, password });
  }
}

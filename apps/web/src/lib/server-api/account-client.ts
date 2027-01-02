// The signed-in user's own account (AC-01.5 to AC-01.8) for the server build's /settings/account:
// `GET` and `PATCH /api/account`, `POST /api/account/password`, the two sign-outs (SV-04.9) and
// `DELETE /api/account` with the count of diagrams that go with it (AC-02).
// The confirmation of its email is there too (AC-06.1).
// A missing or wrong current password is 422 `wrong_password` with the error under
// `current_password` (decision D8 of the instance-settings-and-accounts plan); every failure is an
// `AuthRequestError` (server-api-request.ts).
import { webAddress, type AuthUser } from "#lib/server-api/auth-client.ts";
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

/** The account as its own endpoints answer it. */
export type AccountUser = AuthUser & {
  /** Whether the email is confirmed (AC-06.1). */
  email_confirmed: boolean;
  /** Without a password, a sign-in at the provider stands in for it (TM-08.9). */
  has_password: boolean;
  /** Whether the account is connected to the provider in use (TM-08.6). */
  provider_connected: boolean;
  /** The names of the teams the provider put the person into, which disconnecting ends. */
  teams_from_provider: string[];
};

/** Whether programs may use this server, and the public address the admin gave it, if any. */
export type ApiAccess = { isOpen: boolean; publicUrl: string | null };

/** Where somebody who just signed out here can sign out of the provider too (TM-08.9). */
export type ProviderSignOut = { providerName: string; address: string };

/** What the profile form changes; a field left out keeps its stored value. */
export type ProfileChanges = {
  name?: string;
  email?: string;
  /** Needed only for a new email, and not by an account without a password. */
  currentPassword?: string;
};

/** The password form's values; an account without a password has no current one. */
export type PasswordChange = { currentPassword?: string; newPassword: string };

/** The delete account dialog's values: the password, if there is one, and the email typed out (AC-02.2). */
export type AccountDeletion = { password?: string; confirmation: string };

const emailConfirmationPath = "/api/account/email-confirmation";

/** The account endpoints, on a `fetch` that tests can replace. */
export class AccountClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/account`: the signed-in user. */
  async readAccount(): Promise<AccountUser> {
    const answer = await this.#requester.send<{ user: AccountUser }>("GET", "/api/account");
    return answer.user;
  }

  /** What `GET /api/account` says about this server's API for programs (AP-10.8, MC-05.3). */
  async readApiAccess(): Promise<ApiAccess> {
    const answer = await this.#requester.send<{ api_open: boolean; public_url?: string | null }>(
      "GET",
      "/api/account",
    );
    return { isOpen: answer.api_open, publicUrl: answer.public_url ?? null };
  }

  /** `PATCH /api/account` with only the given fields; answers the user as stored now. */
  async updateProfile(changes: ProfileChanges): Promise<AccountUser> {
    const body: Record<string, string> = {};
    if (changes.name !== undefined) {
      body.name = changes.name;
    }
    if (changes.email !== undefined) {
      body.email = changes.email;
    }
    if (changes.currentPassword !== undefined) {
      body.current_password = changes.currentPassword;
    }
    const answer = await this.#requester.send<{ user: AccountUser }>("PATCH", "/api/account", body);
    return answer.user;
  }

  /** `POST /api/account/password`: 204; this session stays and every other one ends (AC-01.6). */
  async changePassword(change: PasswordChange): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", "/api/account/password", {
      current_password: change.currentPassword,
      new_password: change.newPassword,
    });
  }

  /** `POST /api/account/email-confirmation`: mails the link that confirms the email (AC-06.1). */
  async sendEmailConfirmation(): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", emailConfirmationPath);
  }

  /** `PUT` with the link's token: confirms the email, for the account the link was made for only. */
  async confirmEmail(token: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", emailConfirmationPath, { token });
  }

  /**
   * `POST /api/auth/sign-out`: ends this browser's session (SV-04.9). It answers where to sign out of
   * the provider too, when the session came from there and the provider has such an address (TM-08.9).
   */
  async signOut(): Promise<ProviderSignOut | null> {
    const answer = await this.#requester.sendForOptionalAnswer<{
      provider_sign_out?: { provider_name?: unknown; address?: unknown };
    }>("POST", "/api/auth/sign-out");
    const providerName = answer?.provider_sign_out?.provider_name;
    const address = answer?.provider_sign_out?.address;
    return typeof providerName === "string" &&
      typeof address === "string" &&
      webAddress.test(address)
      ? { providerName, address }
      : null;
  }

  /** `POST /api/auth/sign-out-everywhere`: ends every session of the user (SV-04.9). */
  async signOutEverywhere(): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", "/api/auth/sign-out-everywhere");
  }

  /**
   * `DELETE /api/account`: 204 deletes the user, their diagrams and sessions and clears the cookie
   * (AC-02.2). A wrong password is 422 `wrong_password` under `current_password`.
   */
  async deleteAccount(deletion: AccountDeletion): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", "/api/account", {
      password: deletion.password,
      confirmation: deletion.confirmation,
    });
  }

  /** How many diagrams the user has: the length of `GET /api/diagrams` (not paged, DM-01.8). */
  async countDiagrams(): Promise<number> {
    const diagrams = await this.#requester.send<unknown>("GET", "/api/diagrams");
    if (!Array.isArray(diagrams)) {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return diagrams.length;
  }
}

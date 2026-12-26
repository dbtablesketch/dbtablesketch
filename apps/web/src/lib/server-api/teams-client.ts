// The server's team endpoints for the server build's pages. So far the ones of the invitation page
// (TM-01.3 to TM-01.6): the token goes in a body only, never in an address. Every failure is an
// `AuthRequestError` (server-api-request.ts).
import type { AuthUser } from "#lib/server-api/auth-client.ts";
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

export type TeamRole = "member" | "admin" | "owner";

/** A team as the API shows it, with the role of the person asking. */
export type Team = { id: string; name: string; role: TeamRole };

/** What an invitation is about, as whoever has its link sees it (TM-01.3). */
export type OpenedInvitation = {
  teamName: string;
  inviterName: string;
  role: "member" | "admin";
  /** The invited email. */
  email: string;
  /** Whether the invited person may make an account on this server (TM-01.5). */
  canCreateAccount: boolean;
};

/** The form's values when the invited person makes an account; its email is the invited one. */
export type InvitedSignUpDetails = { token: string; name: string; password: string };

/** The team endpoints, on a `fetch` that tests can replace. */
export class TeamsClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `POST /api/invitations/read`: needs no session; 404 `invitation_not_found`. */
  async readInvitation(token: string): Promise<OpenedInvitation> {
    const answer = await this.#requester.send<Record<string, unknown>>(
      "POST",
      "/api/invitations/read",
      { token },
    );
    const { team_name: teamName, inviter_name: inviterName, role, email } = answer;
    if (
      typeof teamName !== "string" ||
      typeof inviterName !== "string" ||
      typeof email !== "string" ||
      (role !== "member" && role !== "admin")
    ) {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return {
      teamName,
      inviterName,
      role,
      email,
      canCreateAccount: answer.can_create_account === true,
    };
  }

  /**
   * `POST /api/invitations/sign-up`: makes the account with the invited email and signs it in (the
   * server sets the cookie). The invitation still works afterwards.
   */
  async signUpWithInvitation(details: InvitedSignUpDetails): Promise<AuthUser> {
    const answer = await this.#requester.send<{ user: AuthUser }>(
      "POST",
      "/api/invitations/sign-up",
      { token: details.token, name: details.name, password: details.password },
    );
    return answer.user;
  }

  /** `POST /api/invitations/accept`: the signed-in person is in the team that is answered. */
  async acceptInvitation(token: string): Promise<Team> {
    return this.#requester.send<Team>("POST", "/api/invitations/accept", { token });
  }
}

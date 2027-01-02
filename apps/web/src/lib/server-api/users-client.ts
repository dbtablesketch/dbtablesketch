// The instance's accounts for its admin and the invitations to it (SV-10). Every failure is an
// `AuthRequestError` (server-api-request.ts).
import { photoOf } from "#lib/server-api/person-photo.ts";
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";
import {
  madeInvitationOf,
  pendingInvitationOf,
  type MadeInvitation,
  type MadeInvitationBody,
  type PendingInvitation,
  type PendingInvitationBody,
} from "#lib/server-api/teams-client.ts";

/** What an account may do on the instance. */
export type InstanceRole = "admin" | "member";

/** An account as the list tells it. */
export type ListedUser = {
  id: string;
  /** Empty for an account from before names were asked for. */
  name: string;
  email: string;
  role: InstanceRole;
  isSuspended: boolean;
  /** RFC 3339 text. */
  createdAt: string;
  /** RFC 3339 text, null when it was never stored. */
  lastSignInAt: string | null;
  /** Where the person's photo is (AC-07); null or left out without one. */
  photoAddress?: string | null;
};

export type UserPage = {
  /** By name, 50 at most. */
  users: ListedUser[];
  /** What the next page is read with, null on the last one. */
  nextCursor: string | null;
  /** The last admin who is not suspended, on the page or not; null while there is another. */
  lastAdminId: string | null;
};

/** A team whose only owner would go while others are in it. */
export type OwnerlessTeam = {
  id: string;
  name: string;
  /** Everybody else in it, by name; a name can be empty. */
  members: { id: string; name: string }[];
};

/** What deleting an account would do (SV-10.5). */
export type DeletionOutlook = {
  personalDiagramCount: number;
  /** The teams nobody else is in, which go too. */
  deletedTeamCount: number;
  ownerlessTeams: OwnerlessTeam[];
};

/** The endpoints of the accounts, on a `fetch` that tests can replace. */
export class UsersClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/instance/users`: the accounts whose name or email has the text, all without one. */
  async readPage(searchedText: string, cursor: string | null): Promise<UserPage> {
    const search = new URLSearchParams();
    if (searchedText !== "") {
      search.set("search", searchedText);
    }
    if (cursor !== null) {
      search.set("cursor", cursor);
    }
    const answer = await this.#requester.send<Partial<UserPageBody> | null>(
      "GET",
      `/api/instance/users${search.size === 0 ? "" : `?${search}`}`,
    );
    if (!Array.isArray(answer?.users)) {
      throw this.#unexpectedAnswer();
    }
    return {
      users: answer.users.map(listedUserOf),
      nextCursor: answer.next_cursor ?? null,
      lastAdminId: answer.last_admin_id ?? null,
    };
  }

  /** `PUT` and `DELETE .../suspension`: 409 `last_admin`, 404 `not_found`. */
  async setSuspended(userId: string, isSuspended: boolean): Promise<void> {
    await this.#requester.sendWithoutAnswer(
      isSuspended ? "PUT" : "DELETE",
      `${userPath(userId)}/suspension`,
    );
  }

  /** `PUT .../role`: 409 `last_admin`, 404 `not_found`. */
  async setRole(userId: string, role: InstanceRole): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", `${userPath(userId)}/role`, { role });
  }

  /** `DELETE .../avatar` (AC-07.7): also without a photo; 404 `not_found`. */
  async removePhoto(userId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", `${userPath(userId)}/avatar`);
  }

  /** `GET .../deletion`: 404 `not_found`. */
  async readDeletionOutlook(userId: string): Promise<DeletionOutlook> {
    const answer = await this.#requester.send<Partial<DeletionOutlookBody> | null>(
      "GET",
      `${userPath(userId)}/deletion`,
    );
    if (
      typeof answer?.personal_diagram_count !== "number" ||
      typeof answer.deleted_team_count !== "number" ||
      !Array.isArray(answer.ownerless_teams)
    ) {
      throw this.#unexpectedAnswer();
    }
    return {
      personalDiagramCount: answer.personal_diagram_count,
      deletedTeamCount: answer.deleted_team_count,
      ownerlessTeams: answer.ownerless_teams,
    };
  }

  /**
   * `DELETE /api/instance/users/{user_id}` with the email typed out and the new owner's id by the id of
   * the team: 409 `last_owner`, 422 `not_in_team` and `confirmation_mismatch`, 404 `not_found`.
   */
  async deleteUser(
    userId: string,
    confirmation: string,
    newOwnerIds: Record<string, string>,
  ): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", userPath(userId), {
      confirmation,
      new_owners: newOwnerIds,
    });
  }

  /** `GET /api/instance/invitations`: the ones that still work, by email. */
  async listInvitations(): Promise<PendingInvitation[]> {
    const answer = await this.#requester.send<unknown>("GET", invitationsPath);
    if (!Array.isArray(answer)) {
      throw this.#unexpectedAnswer();
    }
    return (answer as PendingInvitationBody[]).map(pendingInvitationOf);
  }

  /** `POST /api/instance/invitations`: takes the place of one for this email. */
  async invite(email: string): Promise<MadeInvitation> {
    return madeInvitationOf(
      await this.#requester.send<MadeInvitationBody>("POST", invitationsPath, { email }),
    );
  }

  /** `DELETE /api/instance/invitations/{invitation_id}`: also when there is none. */
  async revokeInvitation(invitationId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer(
      "DELETE",
      `${invitationsPath}/${encodeURIComponent(invitationId)}`,
    );
  }

  /**
   * `POST /api/instance/invitations/{invitation_id}/send-again` (TM-09.4): with a new link, the old one
   * stops working; 404 `invitation_not_found`.
   */
  async sendInvitationAgain(invitationId: string): Promise<MadeInvitation> {
    return madeInvitationOf(
      await this.#requester.send<MadeInvitationBody>(
        "POST",
        `${invitationsPath}/${encodeURIComponent(invitationId)}/send-again`,
      ),
    );
  }

  #unexpectedAnswer(): AuthRequestError {
    return new AuthRequestError({
      code: unexpectedAnswerCode,
      message: this.#messages.unexpectedAnswer,
      status: 200,
    });
  }
}

const invitationsPath = "/api/instance/invitations";
const userPath = (userId: string) => `/api/instance/users/${encodeURIComponent(userId)}`;

type ListedUserBody = {
  id: string;
  name: string;
  email: string;
  role: InstanceRole;
  suspended: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  /** The id of their photo, null without one (AC-07.6). */
  avatar_id?: string | null;
};

type UserPageBody = {
  users: ListedUserBody[];
  next_cursor: string | null;
  last_admin_id: string | null;
};

type DeletionOutlookBody = {
  personal_diagram_count: number;
  deleted_team_count: number;
  ownerless_teams: OwnerlessTeam[];
};

function listedUserOf(body: ListedUserBody): ListedUser {
  return {
    id: body.id,
    name: body.name,
    email: body.email,
    role: body.role,
    isSuspended: body.suspended,
    createdAt: body.created_at,
    lastSignInAt: body.last_sign_in_at,
    ...photoOf(body.avatar_id),
  };
}

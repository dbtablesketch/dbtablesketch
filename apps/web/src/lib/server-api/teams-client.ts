// The server's team endpoints for the server build's pages: teams with their members and pending
// invitations (TM-01, TM-02), and the invitation page's (TM-01.3 to TM-01.6), whose token goes in a
// body only, never in an address. Every failure is an `AuthRequestError` (server-api-request.ts).
import type { AuthUser } from "#lib/server-api/auth-client.ts";
import {
  madeEmailStatusOf,
  pendingEmailStatusOf,
  type MadeEmailStatus,
  type PendingEmailStatus,
} from "#lib/server-api/invitation-email.ts";
import { photoOf } from "#lib/server-api/person-photo.ts";
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { GuestLevel } from "./access-client.ts";

export type TeamRole = "member" | "admin" | "owner";

/** A team as the API shows it, with the role of the person asking. */
export type Team = { id: string; name: string; role: TeamRole };

/** A person in a team, as its members see each other. */
export type TeamMember = {
  userId: string;
  name: string;
  email: string;
  role: TeamRole;
  /** Set for somebody the sign-in provider put into the team, whose role it decides (TM-10.4). */
  isFromProvider?: true;
  /** Where the person's photo is (AC-07); null or left out without one. */
  photoAddress?: string | null;
};

/** A user group of a team (TM-05), with the ids of the people in it. */
export type UserGroup = { id: string; name: string; isEveryone: boolean; memberUserIds: string[] };

/** A user group as the list of them has it (TM-05.6). */
export type ListedUserGroup = UserGroup & {
  /** What the group gets on each new diagram of the team; null for nothing (TM-05.4). */
  defaultLevel: AccessLevel | null;
  /** How many diagrams the group has access to; null for a plain member, who is not told. */
  diagramCount: number | null;
};

/** What to change of a group; a missing field stays as it is. */
export type UserGroupChange = { name?: string; defaultLevel?: AccessLevel | null };

/** The roles an invitation can give (TM-01.2). */
export type InvitedRole = "member" | "admin";

/** An invitation nobody has accepted yet, as the team's admins see it. */
export type PendingInvitation = {
  id: string;
  email: string;
  role: InvitedRole;
  inviterName: string;
  /** RFC 3339 text. */
  expiresAt: string;
  emailStatus: PendingEmailStatus;
};

/** An invitation just made. No other answer ever holds its link (TM-01.2). */
export type MadeInvitation = {
  email: string;
  role: InvitedRole;
  expiresAt: string;
  link: string;
  emailStatus: MadeEmailStatus;
};

/** What an invitation is to: a team, one diagram as a guest (TM-06.1), or the instance (SV-10.2). */
export type InvitationTarget =
  | { kind: "team"; teamName: string; role: InvitedRole }
  | { kind: "diagram"; diagramName: string; level: GuestLevel }
  | { kind: "instance" };

/** What an invitation is about, as whoever has its link sees it (TM-01.3, TM-06.2). */
export type OpenedInvitation = InvitationTarget & {
  inviterName: string;
  /** The invited email. */
  email: string;
  /** Whether the invited person may make an account on this server (TM-01.5). */
  canCreateAccount: boolean;
};

/** Where the person is after accepting; a diagram's level can be above the invitation's. */
export type AcceptedInvitation =
  ({ kind: "team" } & Team) | { kind: "diagram"; id: string; name: string; level: AccessLevel };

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

  /** `GET /api/teams`: the person's teams by name. */
  async listTeams(): Promise<Team[]> {
    return this.#list<Team>("/api/teams");
  }

  /** `POST /api/teams`: the new team, whose owner is the person (TM-01.1). */
  async createTeam(name: string): Promise<Team> {
    return this.#requester.send<Team>("POST", "/api/teams", { name });
  }

  /** `GET /api/teams/{team_id}`: 404 `not_found` for whoever is not in it. */
  async readTeam(teamId: string): Promise<Team> {
    return this.#requester.send<Team>("GET", teamPath(teamId));
  }

  /** `PATCH /api/teams/{team_id}`: the team under its new name. */
  async renameTeam(teamId: string, name: string): Promise<Team> {
    return this.#requester.send<Team>("PATCH", teamPath(teamId), { name });
  }

  /** `DELETE /api/teams/{team_id}` with its name typed out (TM-01.8). */
  async deleteTeam(teamId: string, confirmation: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", teamPath(teamId), { confirmation });
  }

  /** How many diagrams the team has: an owner's list of them holds every one. */
  async countTeamDiagrams(teamId: string): Promise<number> {
    const diagrams = await this.#list<unknown>(
      `/api/diagrams?team_id=${encodeURIComponent(teamId)}`,
    );
    return diagrams.length;
  }

  /** `GET /api/teams/{team_id}/members`: by name. */
  async listMembers(teamId: string): Promise<TeamMember[]> {
    const members = await this.#list<TeamMemberBody>(teamPath(teamId, "members"));
    return members.map(teamMemberOf);
  }

  /** `GET /api/teams/{team_id}/groups`: Everyone and the team's own. */
  async listGroups(teamId: string): Promise<ListedUserGroup[]> {
    const groups = await this.#list<UserGroupBody>(teamPath(teamId, "groups"));
    return groups.map((group) => ({
      id: group.id,
      name: group.name,
      isEveryone: group.is_everyone,
      memberUserIds: group.member_user_ids,
      defaultLevel: group.default_level,
      diagramCount: group.diagram_count ?? null,
    }));
  }

  /** `POST /api/teams/{team_id}/groups` (TM-05.2): 409 `group_name_taken`. */
  async createGroup(teamId: string, name: string, defaultLevel: AccessLevel | null): Promise<void> {
    const body = { name, default_level: defaultLevel };
    await this.#requester.send<unknown>("POST", teamPath(teamId, "groups"), body);
  }

  /** `PATCH /api/teams/{team_id}/groups/{group_id}` (TM-05.1, TM-05.2). */
  async changeGroup(teamId: string, groupId: string, change: UserGroupChange): Promise<void> {
    // JSON leaves an undefined field out, and null is the level none.
    const body = { name: change.name, default_level: change.defaultLevel };
    await this.#requester.send<unknown>("PATCH", teamPath(teamId, "groups", groupId), body);
  }

  /** `DELETE /api/teams/{team_id}/groups/{group_id}` (TM-05.5): its grants go with it. */
  async deleteGroup(teamId: string, groupId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", teamPath(teamId, "groups", groupId));
  }

  /** `PUT /api/teams/{team_id}/groups/{group_id}/members/{user_id}` (TM-05.3): 422 `not_in_team`. */
  async addGroupMember(teamId: string, groupId: string, userId: string): Promise<void> {
    const path = teamPath(teamId, "groups", groupId, "members", userId);
    await this.#requester.sendWithoutAnswer("PUT", path);
  }

  /** `DELETE /api/teams/{team_id}/groups/{group_id}/members/{user_id}` (TM-05.5). */
  async removeGroupMember(teamId: string, groupId: string, userId: string): Promise<void> {
    const path = teamPath(teamId, "groups", groupId, "members", userId);
    await this.#requester.sendWithoutAnswer("DELETE", path);
  }

  /** `PATCH /api/teams/{team_id}/members/{user_id}` (TM-02.3): 409 `last_owner`. */
  async changeRole(teamId: string, userId: string, role: TeamRole): Promise<TeamMember> {
    const path = teamPath(teamId, "members", userId);
    return teamMemberOf(await this.#requester.send<TeamMemberBody>("PATCH", path, { role }));
  }

  /** `DELETE /api/teams/{team_id}/members/{user_id}` (TM-01.7). */
  async removeMember(teamId: string, userId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", teamPath(teamId, "members", userId));
  }

  /** `DELETE /api/teams/{team_id}/members/me` (TM-01.7): 409 `last_owner`. */
  async leaveTeam(teamId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", teamPath(teamId, "members", "me"));
  }

  /** `GET /api/teams/{team_id}/invitations`: the ones that still work, by email. */
  async listInvitations(teamId: string): Promise<PendingInvitation[]> {
    const invitations = await this.#list<PendingInvitationBody>(teamPath(teamId, "invitations"));
    return invitations.map(pendingInvitationOf);
  }

  /** `POST /api/teams/{team_id}/invitations` (TM-01.2): takes the place of one for this email. */
  async invite(teamId: string, email: string, role: InvitedRole): Promise<MadeInvitation> {
    const path = teamPath(teamId, "invitations");
    return madeInvitationOf(
      await this.#requester.send<MadeInvitationBody>("POST", path, { email, role }),
    );
  }

  /** `DELETE /api/teams/{team_id}/invitations/{invitation_id}`: also when there is none. */
  async revokeInvitation(teamId: string, invitationId: string): Promise<void> {
    const path = teamPath(teamId, "invitations", invitationId);
    await this.#requester.sendWithoutAnswer("DELETE", path);
  }

  /**
   * `POST /api/teams/{team_id}/invitations/{invitation_id}/send-again` (TM-09.4): with a new link, the
   * old one stops working; 404 `invitation_not_found`.
   */
  async sendInvitationAgain(teamId: string, invitationId: string): Promise<MadeInvitation> {
    const path = teamPath(teamId, "invitations", invitationId, "send-again");
    return madeInvitationOf(await this.#requester.send<MadeInvitationBody>("POST", path));
  }

  /** `POST /api/invitations/read`: needs no session; 404 `invitation_not_found`. */
  async readInvitation(token: string): Promise<OpenedInvitation> {
    const answer = await this.#requester.send<Record<string, unknown>>(
      "POST",
      "/api/invitations/read",
      { token },
    );
    const { inviter_name: inviterName, email } = answer;
    const target = invitationTargetOf(answer);
    if (target === null || typeof inviterName !== "string" || typeof email !== "string") {
      throw this.#unexpectedAnswer();
    }
    return {
      ...target,
      inviterName,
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

  /** `POST /api/invitations/accept`: the signed-in person can open what is answered. */
  async acceptInvitation(token: string): Promise<AcceptedInvitation> {
    return this.#requester.send<AcceptedInvitation>("POST", "/api/invitations/accept", { token });
  }

  /** An answer that has to be a list. */
  async #list<Entry>(path: string): Promise<Entry[]> {
    const answer = await this.#requester.send<unknown>("GET", path);
    if (!Array.isArray(answer)) {
      throw this.#unexpectedAnswer();
    }
    return answer as Entry[];
  }

  #unexpectedAnswer(): AuthRequestError {
    return new AuthRequestError({
      code: unexpectedAnswerCode,
      message: this.#messages.unexpectedAnswer,
      status: 200,
    });
  }
}

/** What the answer says the invitation is to; null when it says nothing this app knows. */
function invitationTargetOf(answer: Record<string, unknown>): InvitationTarget | null {
  const { kind, team_name: teamName, role, diagram_name: diagramName, level } = answer;
  if (kind === "team" && typeof teamName === "string" && (role === "member" || role === "admin")) {
    return { kind, teamName, role };
  }
  if (
    kind === "diagram" &&
    typeof diagramName === "string" &&
    (level === "view" || level === "comment")
  ) {
    return { kind, diagramName, level };
  }
  if (kind === "instance") {
    return { kind };
  }
  return null;
}

type TeamMemberBody = {
  user_id: string;
  name: string;
  email: string;
  role: TeamRole;
  is_from_provider?: boolean;
  /** The id of their photo, null without one (AC-07.6). */
  avatar_id?: string | null;
};

type UserGroupBody = {
  id: string;
  name: string;
  is_everyone: boolean;
  member_user_ids: string[];
  default_level: AccessLevel | null;
  /** Left out for a plain member. */
  diagram_count?: number;
};

export type PendingInvitationBody = {
  id: string;
  email: string;
  role: InvitedRole;
  inviter_name: string;
  expires_at: string;
  email_status: string | null;
};

export type MadeInvitationBody = {
  email: string;
  role: InvitedRole;
  expires_at: string;
  link: string;
  email_status: string;
};

export function pendingInvitationOf(body: PendingInvitationBody): PendingInvitation {
  const { id, email, role, inviter_name, expires_at, email_status } = body;
  return {
    id,
    email,
    role,
    inviterName: inviter_name,
    expiresAt: expires_at,
    emailStatus: pendingEmailStatusOf(email_status),
  };
}

export function madeInvitationOf(body: MadeInvitationBody): MadeInvitation {
  const { email, role, expires_at, link, email_status } = body;
  return {
    email,
    role,
    expiresAt: expires_at,
    link,
    emailStatus: madeEmailStatusOf(email_status),
  };
}

function teamMemberOf(body: TeamMemberBody): TeamMember {
  const { user_id, name, email, role, is_from_provider, avatar_id } = body;
  const member = { userId: user_id, name, email, role, ...photoOf(avatar_id) };
  return is_from_provider === true ? { ...member, isFromProvider: true } : member;
}

/** The address of a team, or of something below it. */
function teamPath(teamId: string, ...partsBelow: string[]): string {
  return ["/api/teams", ...[teamId, ...partsBelow].map(encodeURIComponent)].join("/");
}

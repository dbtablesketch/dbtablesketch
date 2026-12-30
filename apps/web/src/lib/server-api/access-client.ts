// The server's endpoints for who has access to a diagram (TM-04): the list, the levels given to people
// and user groups, and the invitations of guests (TM-06). Every failure is an `AuthRequestError` (server-api-request.ts).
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

import type { TeamRole } from "./teams-client.ts";

/** Where the level a person really has comes from. */
export type LevelSource =
  | { kind: "owner" }
  | { kind: "team_role"; role: TeamRole }
  /** The level given to the person themselves. */
  | { kind: "grant" }
  | { kind: "group"; groupId: string; name: string };

export type PersonAccess = {
  userId: string;
  name: string;
  email: string;
  /** Not in the diagram's team, so they can only view or comment. */
  isGuest: boolean;
  /** The level given to the person themselves; null without one. */
  grantedLevel: AccessLevel | null;
  /** The level the person really has. */
  level: AccessLevel;
  source: LevelSource;
  /** Where the person's photo is (AC-07); null or left out without one. */
  photoAddress?: string | null;
};

export type GroupAccess = {
  groupId: string;
  name: string;
  /** The built-in group that always holds the whole team. */
  isEveryone: boolean;
  level: AccessLevel;
};

/** What a guest can be given (TM-06.1). */
export type GuestLevel = Extract<AccessLevel, "view" | "comment">;

/** An invitation to the diagram nobody has accepted yet (TM-06.1). */
export type GuestInvitation = {
  id: string;
  email: string;
  level: GuestLevel;
  inviterName: string;
  /** RFC 3339 text. */
  expiresAt: string;
  emailStatus: PendingEmailStatus;
};

/** An invitation just made. No other answer ever holds its link. */
export type MadeGuestInvitation = { email: string; link: string; emailStatus: MadeEmailStatus };

/** Who has access to a diagram (TM-04.3). */
export type AccessList = {
  /** Whose members and groups can be given access; null for a personal diagram. */
  teamId: string | null;
  /** The owner of a personal diagram, or the team's owners and admins: nothing here changes them. */
  managers: PersonAccess[];
  people: PersonAccess[];
  groups: GroupAccess[];
  /** The ones that still work, by email. */
  invitations: GuestInvitation[];
};

/** Who a level is given to. */
export type Grantee = { kind: "person" | "group"; id: string };

/** The access endpoints, on a `fetch` that tests can replace. */
export class AccessClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/diagrams/{diagram_id}/access`: 403 `forbidden` below admin. */
  async readAccessList(diagramId: string): Promise<AccessList> {
    const answer = await this.#requester.send<Partial<AccessListBody> | null>(
      "GET",
      accessPath(diagramId),
    );
    const { team_id: teamId = null, managers, people, groups, invitations } = answer ?? {};
    if (
      !Array.isArray(managers) ||
      !Array.isArray(people) ||
      !Array.isArray(groups) ||
      !Array.isArray(invitations)
    ) {
      throw new AuthRequestError({
        code: unexpectedAnswerCode,
        message: this.#messages.unexpectedAnswer,
        status: 200,
      });
    }
    return {
      teamId,
      managers: managers.map(personAccessOf),
      people: people.map(personAccessOf),
      groups: groups.map(({ group_id, name, is_everyone, level }) => ({
        groupId: group_id,
        name,
        isEveryone: is_everyone,
        level,
      })),
      invitations: invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        level: invitation.level,
        inviterName: invitation.inviter_name,
        expiresAt: invitation.expires_at,
        emailStatus: pendingEmailStatusOf(invitation.email_status),
      })),
    };
  }

  /** `PUT` of a person's or a group's level (TM-04.1): 422 `not_in_team` or `guest_level`. */
  async setLevel(diagramId: string, grantee: Grantee, level: AccessLevel): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", granteePath(diagramId, grantee), { level });
  }

  /** `DELETE` of a person's or a group's level (TM-04.1): also when there is none. */
  async removeAccess(diagramId: string, grantee: Grantee): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", granteePath(diagramId, grantee));
  }

  /**
   * `POST /api/diagrams/{diagram_id}/invitations` (TM-06.1): takes the place of one for this email.
   */
  async invite(diagramId: string, email: string, level: GuestLevel): Promise<MadeGuestInvitation> {
    return madeGuestInvitationOf(
      await this.#requester.send<MadeGuestInvitationBody>("POST", invitationsPath(diagramId), {
        email,
        level,
      }),
    );
  }

  /**
   * `POST .../invitations/{invitation_id}/send-again` (TM-09.4): with a new link, the old one stops
   * working; 404 `invitation_not_found`.
   */
  async sendInvitationAgain(diagramId: string, invitationId: string): Promise<MadeGuestInvitation> {
    const path = `${invitationsPath(diagramId)}/${encodeURIComponent(invitationId)}/send-again`;
    return madeGuestInvitationOf(await this.#requester.send<MadeGuestInvitationBody>("POST", path));
  }

  /** `DELETE` of an invitation (TM-06.5): also when there is none. */
  async revokeInvitation(diagramId: string, invitationId: string): Promise<void> {
    const path = `${invitationsPath(diagramId)}/${encodeURIComponent(invitationId)}`;
    await this.#requester.sendWithoutAnswer("DELETE", path);
  }
}

type LevelSourceBody =
  | { kind: "owner" }
  | { kind: "team_role"; role: TeamRole }
  | { kind: "grant" }
  | { kind: "group"; group_id: string; name: string };

type PersonAccessBody = {
  user_id: string;
  name: string;
  email: string;
  is_guest: boolean;
  granted_level: AccessLevel | null;
  level: AccessLevel;
  source: LevelSourceBody;
  /** The id of their photo, null without one (AC-07.6). */
  avatar_id?: string | null;
};

type GroupAccessBody = {
  group_id: string;
  name: string;
  is_everyone: boolean;
  level: AccessLevel;
};

type GuestInvitationBody = {
  id: string;
  email: string;
  level: GuestLevel;
  inviter_name: string;
  expires_at: string;
  email_status: string | null;
};

type MadeGuestInvitationBody = { email: string; link: string; email_status: string };

type AccessListBody = {
  team_id: string | null;
  managers: PersonAccessBody[];
  people: PersonAccessBody[];
  groups: GroupAccessBody[];
  invitations: GuestInvitationBody[];
};

function madeGuestInvitationOf(body: MadeGuestInvitationBody): MadeGuestInvitation {
  return {
    email: body.email,
    link: body.link,
    emailStatus: madeEmailStatusOf(body.email_status),
  };
}

function personAccessOf(person: PersonAccessBody): PersonAccess {
  const { source } = person;
  return {
    userId: person.user_id,
    name: person.name,
    email: person.email,
    isGuest: person.is_guest,
    grantedLevel: person.granted_level,
    level: person.level,
    source:
      source.kind === "group"
        ? { kind: "group", groupId: source.group_id, name: source.name }
        : source,
    ...photoOf(person.avatar_id),
  };
}

function accessPath(diagramId: string): string {
  return `/api/diagrams/${encodeURIComponent(diagramId)}/access`;
}

function invitationsPath(diagramId: string): string {
  return `/api/diagrams/${encodeURIComponent(diagramId)}/invitations`;
}

function granteePath(diagramId: string, grantee: Grantee): string {
  const kindPath = grantee.kind === "person" ? "users" : "groups";
  return `${accessPath(diagramId)}/${kindPath}/${encodeURIComponent(grantee.id)}`;
}

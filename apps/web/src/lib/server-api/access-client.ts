// The server's endpoints for who has access to a diagram (TM-04): the list, and the levels given to
// people and user groups. Every failure is an `AuthRequestError` (server-api-request.ts).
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
};

export type GroupAccess = {
  groupId: string;
  name: string;
  /** The built-in group that always holds the whole team. */
  isEveryone: boolean;
  level: AccessLevel;
};

/** Who has access to a diagram (TM-04.3). */
export type AccessList = {
  /** Whose members and groups can be given access; null for a personal diagram. */
  teamId: string | null;
  /** The owner of a personal diagram, or the team's owners and admins: nothing here changes them. */
  managers: PersonAccess[];
  people: PersonAccess[];
  groups: GroupAccess[];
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
    const { team_id: teamId = null, managers, people, groups } = answer ?? {};
    if (!Array.isArray(managers) || !Array.isArray(people) || !Array.isArray(groups)) {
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
};

type GroupAccessBody = {
  group_id: string;
  name: string;
  is_everyone: boolean;
  level: AccessLevel;
};

type AccessListBody = {
  team_id: string | null;
  managers: PersonAccessBody[];
  people: PersonAccessBody[];
  groups: GroupAccessBody[];
};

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
  };
}

function accessPath(diagramId: string): string {
  return `/api/diagrams/${encodeURIComponent(diagramId)}/access`;
}

function granteePath(diagramId: string, grantee: Grantee): string {
  const kindPath = grantee.kind === "person" ? "users" : "groups";
  return `${accessPath(diagramId)}/${kindPath}/${encodeURIComponent(grantee.id)}`;
}

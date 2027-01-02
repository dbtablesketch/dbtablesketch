// The design preview's pretend server for people, groups and guests in Manage access (TM-04, TM-06): a personal
// diagram of Ada's, or one in a team of its own. It works out what each person really has, as the
// server does, and keeps nothing after a reload.
import { resolve } from "$app/paths";

import {
  highestGroupOf,
  isHigher,
  withEntry,
  type AccessEntry,
} from "#lib/features/sharing/people-access-rules.ts";
import type { PeopleAccessPorts } from "#lib/features/sharing/people-access.svelte.ts";
import type {
  AccessList,
  Grantee,
  GuestInvitation,
  GuestLevel,
  PersonAccess,
} from "#lib/server-api/access-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { TeamMember, UserGroup } from "#lib/server-api/teams-client.ts";

import { previewPhotoOf } from "./preview-photos.ts";

const owner: TeamMember = {
  userId: "ada",
  name: "Ada Admin",
  email: "ada@example.com",
  role: "owner",
};

const teamMembers: TeamMember[] = [
  owner,
  { userId: "ana", name: "Ana Example", email: "ana@example.com", role: "member" },
  { userId: "bea", name: "Bea Member", email: "bea@example.com", role: "member" },
  { userId: "cleo", name: "Cleo Example", email: "cleo@example.com", role: "admin" },
  { userId: "finn", name: "Finn Sample", email: "finn@example.com", role: "member" },
];

const teamGroups: UserGroup[] = [
  {
    id: "everyone",
    name: "Everyone",
    isEveryone: true,
    memberUserIds: teamMembers.map(({ userId }) => userId),
  },
  { id: "backend", name: "Backend", isEveryone: false, memberUserIds: ["ana", "finn"] },
];

function managerOf(member: TeamMember, isPersonal: boolean): PersonAccess {
  const { userId, name, email, role } = member;
  return {
    userId,
    name,
    email,
    isGuest: false,
    grantedLevel: null,
    level: "admin",
    photoAddress: previewPhotoOf(userId),
    source: isPersonal ? { kind: "owner" } : { kind: "team_role", role },
  };
}

function personOf(name: string, grantedLevel: "view" | "comment", isGuest: boolean): PersonAccess {
  const userId = name.split(" ")[0]!.toLowerCase();
  return {
    userId,
    name,
    email: `${userId}@example.com`,
    isGuest,
    grantedLevel,
    level: grantedLevel,
    source: { kind: "grant" },
    photoAddress: previewPhotoOf(userId),
  };
}

const invitationLifetimeMilliseconds = 7 * 24 * 60 * 60 * 1000;

function invitationOf(email: string, level: GuestLevel): GuestInvitation {
  const expiresAt = new Date(Date.now() + invitationLifetimeMilliseconds).toISOString();
  return {
    id: `invitation-${email}`,
    email,
    level,
    inviterName: owner.name,
    expiresAt,
    emailStatus: null,
  };
}

const personalAccess: AccessList = {
  teamId: null,
  managers: [managerOf(owner, true)],
  people: [],
  groups: [],
  invitations: [],
};

const teamAccess: AccessList = {
  teamId: "preview-team",
  managers: teamMembers
    .filter(({ role }) => role !== "member")
    .map((member) => managerOf(member, false)),
  people: [personOf("Bea Member", "view", false), personOf("Gus Guest", "comment", true)],
  groups: [{ groupId: "everyone", name: "Everyone", isEveryone: true, level: "edit" }],
  invitations: [invitationOf("dan@example.com", "view")],
};

/** What the person really has: their own level, or a group's that is higher. */
function withRealLevel(person: PersonAccess, { groups }: AccessList): PersonAccess {
  const grantedLevel = person.grantedLevel ?? "view";
  const group = person.isGuest ? null : highestGroupOf(person.userId, groups, teamGroups);
  return group !== null && isHigher(group.level, grantedLevel)
    ? {
        ...person,
        level: group.level,
        source: { kind: "group", groupId: group.groupId, name: group.name },
      }
    : { ...person, level: grantedLevel, source: { kind: "grant" } };
}

export function createPreviewPeopleAccessPorts(isInTeam: boolean): PeopleAccessPorts {
  let accessList = isInTeam ? teamAccess : personalAccess;

  function entryOf(grantee: Grantee): AccessEntry {
    if (grantee.kind === "group") {
      const { name = "", isEveryone = false } =
        teamGroups.find(({ id }) => id === grantee.id) ?? {};
      return { kind: "group", groupId: grantee.id, name, isEveryone, level: "view" };
    }
    const listedPerson = accessList.people.find(({ userId }) => userId === grantee.id);
    const member = teamMembers.find(({ userId }) => userId === grantee.id) ?? owner;
    return { kind: "person", ...(listedPerson ?? personOf(member.name, "view", false)) };
  }

  const invitationLink = () => {
    const invitationPath = resolve("/design-preview/invitation/[[state]]", {
      state: "diagram-signed-out",
    });
    return new URL(invitationPath, window.location.href).href;
  };

  return {
    // This server sends no mails, so nothing here speaks of email.
    readIsEmailOn: async () => false,
    readOwnUserId: async () => owner.userId,
    readAccessList: async () => ({
      ...accessList,
      people: accessList.people.map((person) => withRealLevel(person, accessList)),
    }),
    listMembers: async () => teamMembers,
    listGroups: async () => teamGroups,
    setLevel: async (grantee, level) => {
      accessList = withEntry(accessList, entryOf(grantee), level);
    },
    removeAccess: async (grantee) => {
      accessList = withEntry(accessList, entryOf(grantee), null);
    },
    invite: async (typedEmail, level) => {
      const email = typedEmail.trim();
      const isEmail = /^[^\s@]+@[^\s@]+$/.test(email);
      if (!isEmail) {
        const message = "Enter an email address like name@example.com.";
        throw new AuthRequestError({
          code: "invalid_fields",
          message,
          status: 422,
          fields: { email: { code: "email_invalid", message } },
        });
      }
      const otherInvitations = accessList.invitations.filter(
        (invitation) => invitation.email !== email,
      );
      accessList = {
        ...accessList,
        invitations: [...otherInvitations, invitationOf(email, level)],
      };
      return { email, link: invitationLink(), emailStatus: "not_sent" };
    },
    sendInvitationAgain: async (invitationId) => {
      const { email = "" } = accessList.invitations.find(({ id }) => id === invitationId) ?? {};
      return { email, link: invitationLink(), emailStatus: "not_sent" };
    },
    revokeInvitation: async (invitationId) => {
      accessList = {
        ...accessList,
        invitations: accessList.invitations.filter(({ id }) => id !== invitationId),
      };
    },
  };
}

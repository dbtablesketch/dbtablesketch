// The sample team of the design preview (TM-02.6), kept in the page: its buttons work, but nothing is
// asked of a server and nothing outlives a reload.
import type { TeamApiTokensPorts } from "#lib/features/api-tokens/team-api-tokens-state.svelte.ts";
import type { ProviderMembersPorts } from "#lib/features/teams/provider-members-state.svelte.ts";
import type { TeamGroupsPorts } from "#lib/features/teams/team-groups-state.svelte.ts";
import type { TeamSettingsPorts } from "#lib/features/teams/team-settings-state.svelte.ts";
import type { TeamApiToken } from "#lib/server-api/api-tokens-client.ts";
import type {
  InvitedRole,
  ListedUserGroup,
  PendingInvitation,
  Team,
  TeamMember,
  TeamRole,
} from "#lib/server-api/teams-client.ts";
import type { PendingEmailStatus } from "#lib/server-api/invitation-email.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { ClaimValue } from "#lib/server-api/single-sign-on-client.ts";

import { previewPhotoOf } from "./preview-photos.ts";

export const previewTeamName = "Online shop";

export const previewTeams: Team[] = [
  { id: "admin", name: "Data platform", role: "admin" },
  { id: "owner", name: previewTeamName, role: "owner" },
  { id: "member", name: "Support tools", role: "member" },
];

const previewMembers: TeamMember[] = [
  {
    userId: "ada",
    name: "Ada Admin",
    email: "ada@example.com",
    role: "owner",
    photoAddress: previewPhotoOf("ada"),
  },
  {
    userId: "bea",
    name: "Bea Member",
    email: "bea@example.com",
    role: "member",
    photoAddress: previewPhotoOf("bea"),
  },
  {
    userId: "cleo",
    name: "Cleo Example",
    email: "cleo@example.com",
    role: "admin",
    photoAddress: previewPhotoOf("cleo"),
  },
];

/** Who looks at the team, by their role in it. */
export const previewUserIds: Record<TeamRole, string> = {
  owner: "ada",
  admin: "cleo",
  member: "bea",
};

const invitationLifetimeMilliseconds = 7 * 24 * 60 * 60 * 1000;

/** The requests of a team's page on the sample team, as the server would answer them. */
export function previewTeamRequests(
  viewerRole: TeamRole,
  isEmailOn: boolean,
  hasProviderMembers = false,
): Omit<TeamSettingsPorts, "onLeft" | "onDeleted" | "onSignedOut"> {
  const viewerId = previewUserIds[viewerRole];
  const team = { id: "preview-team", name: previewTeamName };
  let members = hasProviderMembers
    ? previewMembers.map((member) =>
        member.role === "owner" ? member : { ...member, isFromProvider: true as const },
      )
    : previewMembers;
  const expiresAt = new Date(Date.now() + invitationLifetimeMilliseconds).toISOString();
  const invitationOf = (
    email: string,
    emailStatus: PendingEmailStatus,
    role: InvitedRole = "member",
    inviterName = "Ada Admin",
  ): PendingInvitation => ({
    id: `invitation-${email}`,
    email,
    role,
    inviterName,
    expiresAt,
    emailStatus,
  });
  let invitations = isEmailOn
    ? [
        // Made before there was a status.
        invitationOf("dan@example.com", null),
        invitationOf("emil.with.a.long.address@accounts.example.com", "sent"),
        invitationOf("fred@example.com", "queued"),
        invitationOf("gina@example.com", "not_sent"),
      ]
    : [invitationOf("dan@example.com", null)];
  const emailStatus = isEmailOn ? "queued" : "not_sent";
  const link = "https://example.com/invite#sample-link";
  const viewer = () => members.find(({ userId }) => userId === viewerId);
  const readTeam = async (): Promise<Team> => ({ ...team, role: viewer()?.role ?? viewerRole });
  return {
    readTeam,
    listMembers: async () => members,
    listInvitations: async () => invitations,
    renameTeam: async (name) => {
      team.name = name.trim();
      return readTeam();
    },
    changeRole: async (changedUserId, role) => {
      members = members.map((member) => {
        if (member.userId !== changedUserId) {
          return member;
        }
        // An owner is one by hand from then on (TM-10.4).
        const { userId, name, email } = member;
        return role === "owner" ? { userId, name, email, role } : { ...member, role };
      });
      return members.find(({ userId }) => userId === changedUserId) as TeamMember;
    },
    removeMember: async (removedUserId) => {
      members = members.filter(({ userId }) => userId !== removedUserId);
    },
    leaveTeam: async () => {},
    invite: async (email: string, role: InvitedRole) => {
      const inviterName = viewer()?.name ?? "";
      invitations = [
        ...invitations.filter((invitation) => invitation.email !== email),
        invitationOf(email, emailStatus, role, inviterName),
      ];
      return { email, role, expiresAt, link, emailStatus };
    },
    readIsEmailOn: async () => isEmailOn,
    sendInvitationAgain: async (invitationId) => {
      const sentInvitation = invitations.find(({ id }) => id === invitationId);
      if (sentInvitation === undefined) {
        throw new Error("the sample team has no such invitation");
      }
      invitations = invitations.map((invitation) =>
        invitation === sentInvitation ? { ...invitation, emailStatus } : invitation,
      );
      const { email, role } = sentInvitation;
      return { email, role, expiresAt, link, emailStatus };
    },
    revokeInvitation: async (invitationId) => {
      invitations = invitations.filter(({ id }) => id !== invitationId);
    },
    countDiagrams: async () => 12,
    deleteTeam: async () => {},
  };
}

const previewGroups: ListedUserGroup[] = [
  {
    id: "everyone",
    name: "Everyone",
    isEveryone: true,
    memberUserIds: previewMembers.map(({ userId }) => userId),
    defaultLevel: "edit",
    diagramCount: 14,
  },
  {
    id: "backend",
    name: "Backend",
    isEveryone: false,
    memberUserIds: ["bea", "cleo"],
    defaultLevel: "admin",
    diagramCount: 12,
  },
  {
    id: "design",
    name: "Design",
    isEveryone: false,
    memberUserIds: [],
    defaultLevel: null,
    diagramCount: 0,
  },
];

/** The requests of the page of the sample team's groups (TM-05.6), as the server would answer them. */
export function previewGroupRequests(viewerRole: TeamRole): Omit<TeamGroupsPorts, "onSignedOut"> {
  let groups = previewGroups;
  const changeGroup = (groupId: string, change: (group: ListedUserGroup) => ListedUserGroup) => {
    groups = groups.map((group) => (group.id === groupId ? change(group) : group));
  };
  const checkedName = (name: string, ownId: string | null) => {
    const isTaken = groups.some(
      (group) => group.id !== ownId && group.name.toLowerCase() === name.trim().toLowerCase(),
    );
    if (isTaken) {
      throw new AuthRequestError({
        code: "group_name_taken",
        message: "The team has a group with this name already.",
        status: 409,
      });
    }
    return name.trim();
  };
  return {
    readTeam: async () => ({ id: "preview-team", name: previewTeamName, role: viewerRole }),
    listMembers: async () => previewMembers,
    listGroups: async () =>
      viewerRole === "member" ? groups.map((group) => ({ ...group, diagramCount: null })) : groups,
    createGroup: async (name, defaultLevel) => {
      const newGroup = {
        id: `group-${name}`,
        name: checkedName(name, null),
        isEveryone: false,
        memberUserIds: [],
        defaultLevel,
        diagramCount: 0,
      };
      groups = [...groups, newGroup];
    },
    changeGroup: async (groupId, change) => {
      const name = change.name === undefined ? undefined : checkedName(change.name, groupId);
      changeGroup(groupId, (group) => ({
        ...group,
        name: name ?? group.name,
        defaultLevel: change.defaultLevel === undefined ? group.defaultLevel : change.defaultLevel,
      }));
    },
    deleteGroup: async (groupId) => {
      groups = groups.filter(({ id }) => id !== groupId);
    },
    addMember: async (groupId, userId) => {
      changeGroup(groupId, (group) => ({
        ...group,
        memberUserIds: [...group.memberUserIds, userId],
      }));
    },
    removeMember: async (groupId, userId) => {
      changeGroup(groupId, (group) => ({
        ...group,
        memberUserIds: group.memberUserIds.filter((memberUserId) => memberUserId !== userId),
      }));
    },
  };
}

const dayMilliseconds = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * dayMilliseconds).toISOString();

/** The tokens that open the sample team: another person's, one's own and an expired one. */
function previewTeamTokens(): TeamApiToken[] {
  const teamId = "preview-team";
  return [
    {
      id: "nightly-report",
      name: "Nightly report",
      teamId,
      scope: "read",
      lastCharacters: "9f3c",
      createdAt: daysFromNow(-10),
      expiresAt: daysFromNow(80),
      lastUsedAt: daysFromNow(-0.5),
      person: { id: "bea", name: "Bea Member" },
    },
    {
      id: "wiki",
      name: "Wiki page of our databases",
      teamId,
      scope: "read_write",
      lastCharacters: "07be",
      createdAt: daysFromNow(-20),
      expiresAt: daysFromNow(345),
      lastUsedAt: null,
      person: { id: previewUserIds.owner, name: "Ada Admin" },
    },
    {
      id: "old-laptop",
      name: "Old laptop",
      teamId,
      scope: "read",
      lastCharacters: "51d2",
      createdAt: daysFromNow(-35),
      expiresAt: daysFromNow(-5),
      lastUsedAt: daysFromNow(-9),
      person: { id: "cleo", name: "Cleo Example" },
    },
  ];
}

/** The requests of the page of the sample team's API tokens (AP-01.8), as the server would answer them. */
export function previewTokenRequests(viewName: string): Omit<TeamApiTokensPorts, "onSignedOut"> {
  return {
    readTeamName: async () => previewTeamName,
    listTokens: async () => {
      if (viewName === "tokens-member") {
        throw new AuthRequestError({
          code: "forbidden",
          message: "Your role in this team does not allow this.",
          status: 403,
        });
      }
      return viewName === "tokens-empty" ? [] : previewTeamTokens();
    },
    revokeToken: async () => {},
  };
}

/** The requests of Members from the provider (TM-10.1), as the server would answer them. */
export function previewProviderRequests(
  viewName: string,
): Omit<ProviderMembersPorts, "onForbidden" | "onSignedOut"> {
  let claimValues: ClaimValue[] =
    viewName === "provider"
      ? [
          { value: "/staff/leads", role: "admin" },
          { value: "designers", role: "member" },
        ]
      : [];
  return {
    readProviderName: async () => (viewName.startsWith("provider") ? "Example" : null),
    listClaimValues: async () => claimValues,
    addClaimValue: async (added) => {
      claimValues = [...claimValues.filter(({ value }) => value !== added.value), added].toSorted(
        (one, other) => (one.value < other.value ? -1 : 1),
      );
    },
    removeClaimValue: async (removedValue) => {
      claimValues = claimValues.filter(({ value }) => value !== removedValue);
    },
  };
}

// The sample team of the design preview (TM-02.6), kept in the page: its buttons work, but nothing is
// asked of a server and nothing outlives a reload.
import type { TeamSettingsPorts } from "#lib/features/teams/team-settings-state.svelte.ts";
import type {
  InvitedRole,
  PendingInvitation,
  Team,
  TeamMember,
  TeamRole,
} from "#lib/server-api/teams-client.ts";

export const previewTeamName = "Online shop";

export const previewTeams: Team[] = [
  { id: "admin", name: "Data platform", role: "admin" },
  { id: "owner", name: previewTeamName, role: "owner" },
  { id: "member", name: "Support tools", role: "member" },
];

const previewMembers: TeamMember[] = [
  { userId: "ada", name: "Ada Admin", email: "ada@example.com", role: "owner" },
  { userId: "bea", name: "Bea Member", email: "bea@example.com", role: "member" },
  { userId: "cleo", name: "Cleo Example", email: "cleo@example.com", role: "admin" },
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
): Omit<TeamSettingsPorts, "onLeft" | "onDeleted" | "onSignedOut"> {
  const viewerId = previewUserIds[viewerRole];
  const team = { id: "preview-team", name: previewTeamName };
  let members = previewMembers;
  const expiresAt = new Date(Date.now() + invitationLifetimeMilliseconds).toISOString();
  let invitations: PendingInvitation[] = [
    {
      id: "invitation-1",
      email: "dan@example.com",
      role: "member",
      inviterName: "Ada Admin",
      expiresAt,
    },
  ];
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
      members = members.map((member) =>
        member.userId === changedUserId ? { ...member, role } : member,
      );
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
        { id: `invitation-${email}`, email, role, inviterName, expiresAt },
      ];
      return { email, role, expiresAt, link: "https://example.com/invite#sample-link" };
    },
    revokeInvitation: async (invitationId) => {
      invitations = invitations.filter(({ id }) => id !== invitationId);
    },
    countDiagrams: async () => 12,
    deleteTeam: async () => {},
  };
}

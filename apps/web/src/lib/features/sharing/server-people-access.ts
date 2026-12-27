// The requests of Manage access's people, groups and guests on a server (TM-04, TM-06), loaded with the dialog.
import { messages } from "#lib/i18n/en.ts";
import { AccessClient } from "#lib/server-api/access-client.ts";
import { AuthClient } from "#lib/server-api/auth-client.ts";
import { TeamsClient } from "#lib/server-api/teams-client.ts";

import type { PeopleAccessPorts } from "./people-access.svelte.ts";

export function createServerPeopleAccessPorts(diagramId: string): PeopleAccessPorts {
  const accessClient = new AccessClient(messages.accountPages);
  const authClient = new AuthClient(messages.accountPages);
  const teamsClient = new TeamsClient(messages.accountPages);
  return {
    readOwnUserId: async () => (await authClient.currentUser())?.id ?? null,
    readAccessList: () => accessClient.readAccessList(diagramId),
    listMembers: (teamId) => teamsClient.listMembers(teamId),
    listGroups: (teamId) => teamsClient.listGroups(teamId),
    setLevel: (grantee, level) => accessClient.setLevel(diagramId, grantee, level),
    removeAccess: (grantee) => accessClient.removeAccess(diagramId, grantee),
    invite: (email, level) => accessClient.invite(diagramId, email, level),
    readIsEmailOn: () => authClient.readIsEmailOn(),
    sendInvitationAgain: (invitationId) =>
      accessClient.sendInvitationAgain(diagramId, invitationId),
    revokeInvitation: (invitationId) => accessClient.revokeInvitation(diagramId, invitationId),
  };
}

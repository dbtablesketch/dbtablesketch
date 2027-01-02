// What becomes of a person's teams when they delete their account (TM-01.9), read for the dialog
// that says so before. The server decides it again in the deletion.
import type { Team, TeamMember } from "#lib/server-api/teams-client.ts";

export type TeamsOfAccount = {
  /** The names of the teams that go too, since nobody else is in them. */
  deletedTeamNames: string[];
  /** The names of the teams that would have no owner, for which the account has to stay. */
  ownerlessTeamNames: string[];
};

type TeamsReader = {
  listTeams(): Promise<Team[]>;
  listMembers(teamId: string): Promise<TeamMember[]>;
};

/** Reads the members of the teams the person owns: only those can go or be left without an owner. */
export async function readTeamsOfAccount(reader: TeamsReader): Promise<TeamsOfAccount> {
  const ownedTeams = (await reader.listTeams()).filter((team) => team.role === "owner");
  const memberLists = await Promise.all(ownedTeams.map((team) => reader.listMembers(team.id)));
  const teamsOfAccount: TeamsOfAccount = { deletedTeamNames: [], ownerlessTeamNames: [] };
  for (const [index, team] of ownedTeams.entries()) {
    const members = memberLists[index] ?? [];
    if (members.length === 1) {
      teamsOfAccount.deletedTeamNames.push(team.name);
    } else if (members.filter((member) => member.role === "owner").length === 1) {
      teamsOfAccount.ownerlessTeamNames.push(team.name);
    }
  }
  return teamsOfAccount;
}

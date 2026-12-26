// What becomes of the teams of a person whose account is deleted (TM-01.9).
import { expect, test } from "vitest";

import type { Team, TeamMember, TeamRole } from "#lib/server-api/teams-client.ts";

import { readTeamsOfAccount } from "./teams-of-account.ts";

const membersWith = (roles: TeamRole[]): TeamMember[] =>
  roles.map((role, index) => ({
    userId: `person-${index}`,
    name: `Person ${index}`,
    email: `person-${index}@example.com`,
    role,
  }));

test("TM-01.9 a team only the person is in goes, and one they alone own with others needs an owner", async () => {
  const teams: Team[] = [
    { id: "alone", name: "Alone", role: "owner" },
    { id: "only-owner", name: "Only owner", role: "owner" },
    { id: "two-owners", name: "Two owners", role: "owner" },
    { id: "admin", name: "Admin", role: "admin" },
  ];
  const members: Record<string, TeamMember[]> = {
    alone: membersWith(["owner"]),
    "only-owner": membersWith(["owner", "member"]),
    "two-owners": membersWith(["owner", "owner"]),
  };
  const askedTeamIds: string[] = [];
  const teamsOfAccount = await readTeamsOfAccount({
    listTeams: async () => teams,
    listMembers: async (teamId) => {
      askedTeamIds.push(teamId);
      return members[teamId] ?? [];
    },
  });
  expect(teamsOfAccount).toEqual({
    deletedTeamNames: ["Alone"],
    ownerlessTeamNames: ["Only owner"],
  });
  expect(askedTeamIds).toEqual(["alone", "only-owner", "two-owners"]);
});

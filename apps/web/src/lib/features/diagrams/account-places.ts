// The places of an account (DM-06) for whoever is not on the dashboard: the editor's Make a copy and
// Switch diagram, and Save to account.
import { messages } from "#lib/i18n/en.ts";
import { TeamsClient, type Team } from "#lib/server-api/teams-client.ts";
import {
  isSamePlace,
  personalPlace,
  placeOfTeam,
  rememberedPlace,
  sharedPlace,
  type AccountPlace,
  type AccountPlaceChoices,
} from "#lib/storage/account-place.ts";
import type { ServerStorage } from "#lib/storage/server-storage.ts";
import { storageProblemOf, type DiagramSummary } from "#lib/storage/storage-adapter.ts";

type PlaceOptions = {
  listTeams?: () => Promise<Pick<Team, "id" | "name">[]>;
  /** The place the dashboard showed last. */
  lastPlace?: AccountPlace;
};

const listTeamsOfPerson = () => new TeamsClient(messages.accountPages).listTeams();

/** Where a new diagram can go, with the place the dashboard showed last chosen first (DM-06.3). */
export async function readAccountPlaceChoices({
  listTeams = listTeamsOfPerson,
  lastPlace = rememberedPlace(),
}: PlaceOptions = {}): Promise<AccountPlaceChoices> {
  const teams = await listTeams();
  const isLastTeamThere =
    lastPlace.kind === "team" && teams.some((team) => team.id === lastPlace.teamId);
  return { teams, firstTeamId: isLastTeamThere ? lastPlace.teamId : null };
}

/**
 * The diagrams of the place the diagram is in. The place shown last is asked first, which has it
 * unless the diagram was opened by its address. The person's own diagrams when no place has it, such
 * as for a file that was never saved.
 */
export async function listPlaceOfDiagram(
  storage: Pick<ServerStorage, "list">,
  diagramId: string,
  { listTeams = listTeamsOfPerson, lastPlace = rememberedPlace() }: PlaceOptions = {},
): Promise<DiagramSummary[]> {
  const holdsDiagram = (summaries: DiagramSummary[]) =>
    summaries.some((summary) => summary.id === diagramId);
  const listOfLastPlace = await listUnlessGone(storage, lastPlace);
  if (holdsDiagram(listOfLastPlace)) {
    return listOfLastPlace;
  }
  const ownDiagrams = isSamePlace(lastPlace, personalPlace)
    ? listOfLastPlace
    : await storage.list(personalPlace);
  if (holdsDiagram(ownDiagrams)) {
    return ownDiagrams;
  }
  const teams = await listTeams();
  for (const place of [...teams.map((team) => placeOfTeam(team.id)), sharedPlace]) {
    if (!isSamePlace(place, lastPlace)) {
      const summaries = await listUnlessGone(storage, place);
      if (holdsDiagram(summaries)) {
        return summaries;
      }
    }
  }
  return ownDiagrams;
}

/** The place's diagrams; none for a team the person is not in any more. */
async function listUnlessGone(
  storage: Pick<ServerStorage, "list">,
  place: AccountPlace,
): Promise<DiagramSummary[]> {
  try {
    return await storage.list(place);
  } catch (error) {
    if (place.kind === "team" && storageProblemOf(error) === "not_found") {
      return [];
    }
    throw error;
  }
}

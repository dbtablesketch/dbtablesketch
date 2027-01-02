// Where a person may move a diagram (DM-06.4, rows A4 and A5 of D24): their own one into a team they
// are in, and a team's as an owner or admin of that team. The server decides; this only leaves out
// what it would refuse.
import { messages } from "#lib/i18n/en.ts";
import type { Team } from "#lib/server-api/teams-client.ts";
import type { AccountPlace } from "#lib/storage/account-place.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

/** A place a diagram can go to; without a team it is the mover's own. */
export type MoveTarget = { readonly teamId: string | null; readonly name: string };

const personalTarget: MoveTarget = { teamId: null, name: messages.accountPlaces.personal };

/** The places left for a diagram of this place; none for whoever may not move it. */
export function moveTargetsOf(
  place: AccountPlace,
  level: AccessLevel,
  teams: readonly Team[],
): readonly MoveTarget[] {
  if (level !== "admin" || place.kind === "shared") {
    return [];
  }
  const teamTargets = teams.map((team) => ({ teamId: team.id, name: team.name }));
  if (place.kind === "personal") {
    return teamTargets;
  }
  // An admin level on a team's diagram can be a grant, which is not enough to take it out.
  const role = teams.find((team) => team.id === place.teamId)?.role;
  return role === "owner" || role === "admin"
    ? [personalTarget, ...teamTargets.filter((target) => target.teamId !== place.teamId)]
    : [];
}

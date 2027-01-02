// Whether a person can open any diagram on the server (NV-10.1): the dashboard knows only the place it
// shows, and somebody with an empty Personal may have a team's diagrams or one shared with them.
import {
  isSamePlace,
  personalPlace,
  placeOfTeam,
  sharedPlace,
  type AccountPlace,
} from "#lib/storage/account-place.ts";

export type OtherPlaces = {
  /** The place that is known to have none. */
  emptyPlace: AccountPlace;
  teams: readonly { readonly id: string }[];
  listDashboard: (place: AccountPlace) => Promise<readonly unknown[]>;
};

/** Asks one place after the other and stops at the first diagram. Throws when a place cannot be read. */
export async function hasAnyDiagramElsewhere({
  emptyPlace,
  teams,
  listDashboard,
}: OtherPlaces): Promise<boolean> {
  const places = [personalPlace, sharedPlace, ...teams.map((team) => placeOfTeam(team.id))];
  for (const place of places) {
    if (!isSamePlace(place, emptyPlace) && (await listDashboard(place)).length > 0) {
      return true;
    }
  }
  return false;
}
